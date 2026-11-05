import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, StatusPesanan } from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '@/prisma/prisma.service';
import {
  BeliLangsungDto,
  CreatePesananDto,
  CreateUlasanPesananDto,
  QueryPesananDto,
  QueryStatistikPesananDto,
} from './dto/pesanan.dto';

// Status hanya boleh maju; selesai & dibatalkan final.
const TRANSISI_TOKO: Record<StatusPesanan, StatusPesanan[]> = {
  menunggu_pembayaran: ['dibayar', 'dibatalkan'],
  dibayar: ['selesai', 'dibatalkan'],
  selesai: [],
  dibatalkan: [],
};

const DETAIL_INCLUDE = {
  toko: { select: { id: true, nama_toko: true, slug: true, nomor_hp: true, logo: true } },
  items: {
    include: {
      produk: { select: { slug: true } },
      ulasan: { select: { id: true, nilai: true, komentar: true, status: true, balasan: true } },
    },
  },
} satisfies Prisma.PesananInclude;

@Injectable()
export class PesananService {
  constructor(private prisma: PrismaService) {}

  // ---------- Customer ----------

  async create(userId: number, dto: CreatePesananDto) {
    await this.assertNomorHp(userId);
    const ids = [...new Set(dto.keranjangIds)];
    const carts = await this.prisma.keranjang.findMany({
      where: { id: { in: ids }, userId },
      include: { produk: true },
    });

    if (carts.length !== ids.length) {
      throw new NotFoundException('Sebagian item keranjang tidak ditemukan');
    }
    const tokoId = carts[0].tokoId;
    if (carts.some((c) => c.tokoId !== tokoId)) {
      throw new BadRequestException('Satu pesanan hanya boleh berisi produk dari satu toko');
    }

    const items = carts.map((c) => this.toItem(c.produk, c.quantiti));
    return this.simpan(userId, tokoId, items, dto.catatan, ids);
  }

  /** Beli langsung dari halaman produk tanpa melalui keranjang. */
  async beliLangsung(userId: number, dto: BeliLangsungDto) {
    await this.assertNomorHp(userId);
    const produk = await this.prisma.produk.findUnique({ where: { id: dto.produkId } });
    if (!produk || produk.status !== 'tampilkan') {
      throw new NotFoundException('Produk tidak ditemukan');
    }
    return this.simpan(userId, produk.tokoId, [this.toItem(produk, dto.quantiti)], dto.catatan);
  }

  private toItem(
    produk: { id: number; nama_produk: string; thumbnail: string | null; harga: number },
    quantiti: number,
  ) {
    const harga = Math.round(produk.harga);
    return {
      produkId: produk.id,
      nama_produk: produk.nama_produk,
      thumbnail: produk.thumbnail,
      harga,
      quantiti,
      subtotal: harga * quantiti,
    };
  }

  private simpan(
    userId: number,
    tokoId: number,
    items: ReturnType<PesananService['toItem']>[],
    catatan?: string,
    keranjangIds: number[] = [],
  ) {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.pesanan.create({
        data: {
          kode: this.generateKode(),
          userId,
          tokoId,
          total: items.reduce((sum, i) => sum + i.subtotal, 0),
          catatan: catatan?.trim() || null,
          items: { create: items },
        },
        include: DETAIL_INCLUDE,
      });
      if (keranjangIds.length) {
        await tx.keranjang.deleteMany({ where: { id: { in: keranjangIds }, userId } });
      }
      return created;
    });
  }

  private async assertNomorHp(userId: number) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.nomor_hp) {
      throw new BadRequestException('Lengkapi nomor HP di halaman profil sebelum memesan');
    }
  }

  async findMine(userId: number, query: QueryPesananDto) {
    return this.paginate({ userId, ...(query.status && { status: query.status }) }, query);
  }

  async findMineByKode(userId: number, kode: string) {
    const pesanan = await this.prisma.pesanan.findFirst({
      where: { kode, userId },
      include: DETAIL_INCLUDE,
    });
    if (!pesanan) throw new NotFoundException('Pesanan tidak ditemukan');
    return pesanan;
  }

  async cancelMine(userId: number, kode: string) {
    const pesanan = await this.findMineByKode(userId, kode);
    if (pesanan.status !== 'menunggu_pembayaran') {
      throw new BadRequestException('Pesanan hanya bisa dibatalkan saat menunggu pembayaran');
    }
    return this.prisma.pesanan.update({
      where: { id: pesanan.id },
      data: { status: 'dibatalkan' },
    });
  }

  async createUlasan(user: { id: number; username: string }, itemId: number, dto: CreateUlasanPesananDto) {
    const item = await this.prisma.pesananItem.findUnique({
      where: { id: itemId },
      include: { pesanan: true, ulasan: true },
    });

    if (!item || item.pesanan.userId !== user.id) {
      throw new NotFoundException('Item pesanan tidak ditemukan');
    }
    if (item.pesanan.status !== 'selesai') {
      throw new BadRequestException('Ulasan hanya bisa diberikan setelah pesanan selesai');
    }
    if (!item.produkId) {
      throw new BadRequestException('Produk sudah tidak tersedia');
    }
    if (item.ulasan) {
      throw new ConflictException('Item ini sudah diulas');
    }

    return this.prisma.ulasan.create({
      data: {
        produkId: item.produkId,
        pesananItemId: item.id,
        userId: user.id,
        nama: user.username,
        nilai: dto.nilai,
        komentar: dto.komentar?.trim() || null,
      },
    });
  }

  // ---------- Pemilik toko (client) ----------

  async findForToko(userId: number, query: QueryPesananDto) {
    return this.daftar(await this.getTokoId(userId), query);
  }

  async statistikToko(userId: number, query: QueryStatistikPesananDto = {}) {
    return this.statistik(await this.getTokoId(userId), query);
  }

  // ---------- Admin platform (hanya baca, semua toko) ----------

  findForAdmin(query: QueryPesananDto) {
    return this.daftar(query.tokoId, query);
  }

  statistikAdmin(query: QueryStatistikPesananDto) {
    return this.statistik(query.tokoId, query);
  }

  // ---------- Query bersama (tokoId undefined = semua toko) ----------

  private daftar(tokoId: number | undefined, query: QueryPesananDto) {
    const where: Prisma.PesananWhereInput = {};
    if (tokoId) where.tokoId = tokoId;
    if (query.status) where.status = query.status;
    if (query.search) where.kode = { contains: query.search };
    const createdAt = this.rentangTanggal(query.dari, query.sampai);
    if (createdAt) where.createdAt = createdAt;
    return this.paginate(where, query);
  }

  private async statistik(tokoId: number | undefined, query: QueryStatistikPesananDto) {
    const filterToko = tokoId ? { tokoId } : {};
    const createdAt = this.rentangTanggal(query.dari, query.sampai);
    const rentang = createdAt ? { createdAt } : {};
    const hariIni = new Date();
    hariIni.setHours(0, 0, 0, 0);
    const besok = new Date(hariIni);
    besok.setDate(besok.getDate() + 1);

    const [perStatus, pendapatan, pendapatanHariIni] = await this.prisma.$transaction([
      this.prisma.pesanan.groupBy({
        by: ['status'],
        where: { ...filterToko, ...rentang },
        _count: { _all: true },
        orderBy: { status: 'asc' },
      }),
      // Pendapatan = pesanan yang sudah dibayar (termasuk yang sudah selesai).
      this.prisma.pesanan.aggregate({
        where: { ...filterToko, ...rentang, status: { in: ['dibayar', 'selesai'] } },
        _sum: { total: true },
      }),
      // Pendapatan hari ini: pesanan dibuat hari ini yang sudah dibayar; tidak terpengaruh filter tanggal.
      this.prisma.pesanan.aggregate({
        where: {
          ...filterToko,
          createdAt: { gte: hariIni, lt: besok },
          status: { in: ['dibayar', 'selesai'] },
        },
        _sum: { total: true },
      }),
    ]);

    const jumlah: Record<StatusPesanan, number> = {
      menunggu_pembayaran: 0,
      dibayar: 0,
      selesai: 0,
      dibatalkan: 0,
    };
    for (const row of perStatus) {
      jumlah[row.status] = (row._count as { _all: number })._all;
    }

    return {
      ...jumlah,
      total: Object.values(jumlah).reduce((a, b) => a + b, 0),
      pendapatan: pendapatan._sum.total ?? 0,
      pendapatanHariIni: pendapatanHariIni._sum.total ?? 0,
    };
  }

  async updateStatusForToko(userId: number, id: number, status: StatusPesanan) {
    const tokoId = await this.getTokoId(userId);
    const pesanan = await this.prisma.pesanan.findFirst({ where: { id, tokoId } });
    if (!pesanan) throw new NotFoundException('Pesanan tidak ditemukan');

    if (!TRANSISI_TOKO[pesanan.status].includes(status)) {
      throw new BadRequestException(
        `Status tidak bisa diubah dari ${pesanan.status} ke ${status}`,
      );
    }

    return this.prisma.pesanan.update({ where: { id }, data: { status } });
  }

  // ---------- Helpers ----------

  private async paginate(where: Prisma.PesananWhereInput, query: QueryPesananDto) {
    const { page, limit } = query;
    const [data, totalData] = await this.prisma.$transaction([
      this.prisma.pesanan.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          ...DETAIL_INCLUDE,
          user: { select: { username: true, email: true, photo: true, nomor_hp: true } },
        },
      }),
      this.prisma.pesanan.count({ where }),
    ]);
    return {
      data,
      meta: { page, limit, totalData, totalPages: Math.ceil(totalData / limit) },
    };
  }

  /** Rentang tanggal inklusif (waktu server) dari dua string YYYY-MM-DD; undefined bila keduanya kosong. */
  private rentangTanggal(dari?: string, sampai?: string): Prisma.DateTimeFilter | undefined {
    const start = dari ? new Date(`${dari}T00:00:00`) : undefined;
    const end = sampai ? new Date(`${sampai}T00:00:00`) : undefined;
    if (start && isNaN(start.getTime())) throw new BadRequestException('Tanggal mulai tidak valid');
    if (end && isNaN(end.getTime())) throw new BadRequestException('Tanggal akhir tidak valid');
    if (start && end && start > end) {
      throw new BadRequestException('Tanggal mulai tidak boleh setelah tanggal akhir');
    }
    if (end) end.setDate(end.getDate() + 1); // sampai akhir hari terakhir
    if (!start && !end) return undefined;
    return { ...(start && { gte: start }), ...(end && { lt: end }) };
  }

  private async getTokoId(userId: number) {
    const pemilik = await this.prisma.pemilikToko.findUnique({ where: { userId } });
    if (!pemilik) throw new ForbiddenException('Anda tidak terdaftar sebagai pemilik usaha');
    return pemilik.tokoId;
  }

  private generateKode() {
    const d = new Date();
    const tanggal = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    return `INV-${tanggal}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  }
}
