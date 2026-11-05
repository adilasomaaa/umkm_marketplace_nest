import { PemilikToko } from './../pemilik-toko/entities/pemilik-toko.entity';
import { Injectable } from '@nestjs/common';
import { CreateDashboardDto } from './dto/create-dashboard.dto';
import { UpdateDashboardDto } from './dto/update-dashboard.dto';
import { PrismaService } from '@/prisma/prisma.service';

// Bobot poin partisipasi toko; ubah di sini bila aturan penilaian berubah.
const BOBOT_PESANAN = 1; // per pesanan yang tidak dibatalkan
const BOBOT_ULASAN = 1; // per ulasan yang sudah diterima toko
const JUMLAH_TOKO_TERATIF = 10;
const JUMLAH_TERBARU = 6; // baris "terbaru" pada tampilan data dashboard

// YYYY-MM-DD menurut waktu server, sebagai kunci pengelompokan harian.
const kunciHari = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

@Injectable()
export class DashboardService {
  constructor(private readonly prismaService: PrismaService) {}
  async dashboardAdmin() {
    const totalProduk = await this.prismaService.produk.count();
    const totalToko = await this.prismaService.toko.count();
    const totalUlasan = await this.prismaService.ulasan.count();
    const totalPendaftar = await this.prismaService.pendaftar.count();

    return {
      totalProduk,
      totalToko,
      totalUlasan,
      totalPendaftar,
    };
  }

  /** Ringkasan dashboard admin untuk `hari` hari terakhir (termasuk hari ini). */
  async ringkasanAdmin(hari: number) {
    const mulai = new Date();
    mulai.setHours(0, 0, 0, 0);
    mulai.setDate(mulai.getDate() - (hari - 1));
    const periode = { gte: mulai };

    const [pesanan, pendaftar, ulasan, tokoAktif] = await Promise.all([
      this.prismaService.pesanan.findMany({
        where: { createdAt: periode },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          kode: true,
          createdAt: true,
          status: true,
          total: true,
          tokoId: true,
          toko: { select: { nama_toko: true } },
          user: { select: { username: true } },
        },
      }),
      this.prismaService.pendaftar.findMany({
        where: { createdAt: periode },
        orderBy: { createdAt: 'desc' },
        select: { id: true, nama_toko: true, nama_pemilik: true, email: true, createdAt: true, status: true },
      }),
      this.prismaService.ulasan.findMany({
        where: { createdAt: periode, status: 'terima' },
        select: { produk: { select: { tokoId: true } } },
      }),
      this.prismaService.toko.findMany({
        where: { status: 'aktif' },
        select: { id: true, nama_toko: true, slug: true, logo: true },
      }),
    ]);

    // Deret harian lengkap (hari tanpa data bernilai 0).
    const tren = (rows: { createdAt: Date }[]) => {
      const perHari = new Map<string, number>();
      for (let i = 0; i < hari; i++) {
        const d = new Date(mulai);
        d.setDate(mulai.getDate() + i);
        perHari.set(kunciHari(d), 0);
      }
      for (const r of rows) {
        const k = kunciHari(r.createdAt);
        perHari.set(k, (perHari.get(k) ?? 0) + 1);
      }
      return [...perHari].map(([tanggal, jumlah]) => ({ tanggal, jumlah }));
    };

    // Toko teraktif: poin = pesanan (tidak dibatalkan) + ulasan diterima, hanya toko berstatus aktif.
    const pesananPerToko = new Map<number, number>();
    for (const p of pesanan) {
      if (p.status !== 'dibatalkan') {
        pesananPerToko.set(p.tokoId, (pesananPerToko.get(p.tokoId) ?? 0) + 1);
      }
    }
    const ulasanPerToko = new Map<number, number>();
    for (const u of ulasan) {
      ulasanPerToko.set(u.produk.tokoId, (ulasanPerToko.get(u.produk.tokoId) ?? 0) + 1);
    }
    const tokoTeraktif = tokoAktif
      .map((t) => {
        const jumlahPesanan = pesananPerToko.get(t.id) ?? 0;
        const jumlahUlasan = ulasanPerToko.get(t.id) ?? 0;
        return {
          ...t,
          pesanan: jumlahPesanan,
          ulasan: jumlahUlasan,
          poin: jumlahPesanan * BOBOT_PESANAN + jumlahUlasan * BOBOT_ULASAN,
        };
      })
      .filter((t) => t.poin > 0)
      .sort((a, b) => b.poin - a.poin || b.pesanan - a.pesanan || a.nama_toko.localeCompare(b.nama_toko))
      .slice(0, JUMLAH_TOKO_TERATIF);

    const hitungStatus = <S extends string>(rows: { status: S }[], daftar: S[]) =>
      Object.fromEntries(daftar.map((s) => [s, rows.filter((r) => r.status === s).length])) as Record<S, number>;

    return {
      hari,
      bobot: { pesanan: BOBOT_PESANAN, ulasan: BOBOT_ULASAN },
      tokoTeraktif,
      registrasi: {
        total: pendaftar.length,
        ...hitungStatus(pendaftar, ['menunggu', 'diterima', 'ditolak'] as const),
        tren: tren(pendaftar),
        terbaru: pendaftar.slice(0, JUMLAH_TERBARU),
      },
      pemesanan: {
        total: pesanan.length,
        ...hitungStatus(pesanan, ['menunggu_pembayaran', 'dibayar', 'selesai', 'dibatalkan'] as const),
        pendapatan: pesanan
          .filter((p) => p.status === 'dibayar' || p.status === 'selesai')
          .reduce((sum, p) => sum + p.total, 0),
        tren: tren(pesanan),
        terbaru: pesanan.slice(0, JUMLAH_TERBARU).map((p) => ({
          id: p.id,
          kode: p.kode,
          createdAt: p.createdAt,
          status: p.status,
          total: p.total,
          nama_toko: p.toko.nama_toko,
          pembeli: p.user.username,
        })),
      },
    };
  }

  async dashboardClient(user: any) {
    const userFull = await this.prismaService.user.findUnique({
      where: {
        id: user.id,
      },
      include: {
        pemilikToko: {
          include: { toko: true },
        },
      },
    });
    const tokoId = userFull?.pemilikToko?.tokoId;

    if (!tokoId) {
      console.error(
        'ERROR: Toko ID tidak ditemukan pada user yang terautentikasi.',
        user,
      );
      return {
        totalProduk: 0,
        totalPesanan: 0,
        totalUlasan: 0,
        totalPengguna: 0,
      };
    }

    try {
      const [totalProduk, totalPesanan, totalUlasan, totalPengguna] =
        await this.prismaService.$transaction([
          this.prismaService.produk.count({
            where: {
              tokoId: tokoId,
            },
          }),

          this.prismaService.pesanan.count({
            where: {
              tokoId: tokoId,
            },
          }),

          this.prismaService.ulasan.count({
            where: {
              produk: {
                tokoId: tokoId, // Filter Ulasan yang produknya dimiliki oleh tokoId ini
              },
            },
          }),

          this.prismaService.pemilikToko.count({
            where: {
              tokoId: tokoId,
              // Opsional: Filter jika Anda hanya ingin menghitung karyawan, bukan pemilik utama
              // role: { name: 'client_employee' }
            },
          }),
        ]);

      return {
        totalProduk,
        totalPesanan,
        totalUlasan,
        totalPengguna,
      };
    } catch (error) {
      console.error('Error during dashboard transaction:', error);
      throw new Error('Gagal mengambil data dashboard client.');
    }
  }
}
