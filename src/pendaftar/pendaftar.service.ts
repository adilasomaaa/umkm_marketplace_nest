import { generateTokoSlug } from '@/toko/toko-slug';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { buildDefaultPassword } from '@/common/helpers/default-password.helper';
import * as bcrypt from 'bcrypt';
import { CreatePendaftarDto } from './dto/create-pendaftar.dto';
import { UpdatePendaftarDto } from './dto/update-pendaftar.dto';
import { PrismaService } from '@/prisma/prisma.service';
import { EmailService } from '@/email/email.service';
import { PendaftarQueryDto } from './dto/query-pendaftar.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class PendaftarService {
  constructor(
    private prisma: PrismaService,
    private emailService: EmailService,
  ) {}
  async create(createPendaftarDto: CreatePendaftarDto) {
    const { email } = createPendaftarDto;

    const existingUser = await this.prisma.user.findFirst({
      where: { email },
    });

    const existingPendaftar = await this.prisma.pendaftar.findFirst({
      where: { email },
    });

    // Pendaftar yang pernah ditolak boleh mendaftar ulang dengan email yang sama.
    if (existingUser || (existingPendaftar && existingPendaftar.status !== 'ditolak')) {
      throw new ConflictException('Email atau username sudah terdaftar.');
    }

    if (existingPendaftar) {
      await this.prisma.pendaftar.delete({ where: { id: existingPendaftar.id } });
    }

    await this.prisma.pendaftar.create({
      data: {
        nib: createPendaftarDto.nib,
        nama_pemilik: createPendaftarDto.nama_pemilik,
        nama_toko: createPendaftarDto.nama_toko,
        email: createPendaftarDto.email,
        status: 'menunggu',
      },
    });

    return {
      message: 'Pendaftaran berhasil dikirim dan sedang menunggu verifikasi.',
    };
  }

  async findAll(query: PendaftarQueryDto) {
    const { page, limit, search, status } = query; // Destructure semua properti
    const skip = (page - 1) * limit;

    const where: Prisma.PendaftarWhereInput = {};

    if (status && status.length > 0) {
      where.status = {
        in: status,
      };
    }

    if (search) {
      where.OR = [
        { nama_pemilik: { contains: search } },
        { email: { contains: search } },
        { nama_toko: { contains: search } },
      ];
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.pendaftar.findMany({
        skip,
        take: limit,
        where,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.pendaftar.count({ where }),
    ]);

    return {
      data: data,
      meta: {
        page,
        limit,
        totalData: total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: number) {
    const data = await this.prisma.pendaftar.findUnique({
      where: { id: id },
    });

    if (!data) {
      throw new NotFoundException('Data pendaftar tidak ditemukan.');
    }

    return data;
  }

  async update(id: number, updatePendaftarDto: UpdatePendaftarDto) {
    const { status } = updatePendaftarDto;

    const pendaftar = await this.findOne(id);

    if (pendaftar.status !== 'menunggu') {
      throw new BadRequestException(
        `Pendaftar ini sudah ${pendaftar.status} dan tidak dapat diproses lagi.`,
      );
    }

    if (status === 'ditolak') {
      const catatan = updatePendaftarDto.catatan?.trim();
      if (!catatan) {
        throw new BadRequestException('Catatan penolakan wajib diisi.');
      }

      await this.prisma.pendaftar.update({
        where: { id },
        data: { status: 'ditolak', catatan },
      });

      try {
        await this.emailService.sendRejectNotification(pendaftar, catatan);
      } catch (emailError) {
        console.error('Status ditolak tersimpan, tetapi email gagal terkirim:', emailError);
        return { message: 'Pendaftar ditolak, tetapi email pemberitahuan gagal terkirim.' };
      }

      return { message: 'Pendaftar telah ditolak dan email pemberitahuan terkirim.' };
    }

    const existingUser = await this.prisma.user.findFirst({
      where: { email: pendaftar.email },
    });
    if (existingUser) {
      throw new ConflictException('Email pendaftar sudah dipakai akun lain.');
    }

    const rawPassword = buildDefaultPassword(pendaftar.nib, pendaftar.createdAt);
    const hashedPassword = await bcrypt.hash(rawPassword, 10);
    const slug = await generateTokoSlug(this.prisma, pendaftar.nama_toko);

    // Status dan semua data akun dibuat dalam satu transaksi: gagal satu, batal semua.
    const user = await this.prisma.$transaction(async (prisma) => {
      const role = await prisma.role.findUnique({
        where: { name: 'client' },
      });
      if (!role) {
        throw new ConflictException('Role Pemilik Usaha tidak ditemukan');
      }

      const user = await prisma.user.create({
        data: {
          email: pendaftar.email,
          username: pendaftar.email,
          password: hashedPassword,
        },
      });

      await prisma.userRole.create({
        data: { userId: user.id, roleId: role.id },
      });

      const toko = await prisma.toko.create({
        data: {
          nama_toko: pendaftar.nama_toko,
          nib: pendaftar.nib,
          slug,
        },
      });

      await prisma.cabangToko.create({
        data: {
          nama_cabang: pendaftar.nama_toko,
          tokoId: toko.id,
          tipe: 'primer',
          status: 'aktif',
        },
      });

      await prisma.pemilikToko.create({
        data: {
          nama: pendaftar.nama_pemilik,
          jabatan: 'Owner',
          userId: user.id,
          tokoId: toko.id,
        },
      });

      await prisma.pendaftar.update({
        where: { id },
        data: { status: 'diterima', catatan: null },
      });

      return user;
    });

    try {
      await this.emailService.sendAcceptNotification(
        pendaftar,
        user.email,
        rawPassword,
      );
    } catch (emailError) {
      console.error('Akun berhasil dibuat, tetapi email gagal terkirim:', emailError);
      return { message: 'Pendaftar diterima, tetapi email akun gagal terkirim.' };
    }

    return { message: 'Pendaftar diterima dan data akun telah dikirim ke email.' };
  }

  async remove(id: number) {
    const data = await this.findOne(id);
    await this.prisma.pendaftar.delete({
      where: { id },
    });
  }
}
