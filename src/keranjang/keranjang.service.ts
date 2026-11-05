import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateKeranjangDto } from './dto/create-keranjang.dto';
import { UpdateKeranjangDto } from './dto/update-keranjang.dto';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class KeranjangService {
  constructor(private prisma: PrismaService) {}

  async create(userId: number, dto: CreateKeranjangDto) {
    const produk = await this.prisma.produk.findUnique({
      where: { id: dto.produkId },
    });

    if (!produk) {
      throw new NotFoundException('Produk tidak ditemukan');
    }

    const existing = await this.prisma.keranjang.findFirst({
      where: { userId, produkId: produk.id },
    });

    const quantiti = (existing?.quantiti ?? 0) + dto.quantiti;
    const data = { quantiti, totalHarga: Math.round(quantiti * produk.harga) };

    const result = existing
      ? await this.prisma.keranjang.update({ where: { id: existing.id }, data })
      : await this.prisma.keranjang.create({
          data: { ...data, userId, produkId: produk.id, tokoId: produk.tokoId },
        });

    return { message: 'Berhasil menambahkan ke keranjang', data: result };
  }

  findAll(userId: number) {
    return this.prisma.keranjang.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        produk: {
          select: { nama_produk: true, harga: true, thumbnail: true, slug: true },
        },
        toko: {
          select: { nama_toko: true, slug: true, nomor_hp: true },
        },
      },
    });
  }

  async update(userId: number, id: number, dto: UpdateKeranjangDto) {
    const existing = await this.prisma.keranjang.findFirst({
      where: { id, userId },
      include: { produk: true },
    });

    if (!existing) {
      throw new NotFoundException('Item keranjang tidak ditemukan');
    }

    if (!dto.quantiti) return existing;

    return this.prisma.keranjang.update({
      where: { id },
      data: {
        quantiti: dto.quantiti,
        totalHarga: Math.round(dto.quantiti * existing.produk.harga),
      },
    });
  }

  async remove(userId: number, id: number) {
    const existing = await this.prisma.keranjang.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new NotFoundException('Item keranjang tidak ditemukan');
    }

    return this.prisma.keranjang.delete({ where: { id } });
  }
}
