import {
  Logger,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '@/prisma/prisma.service';
import { EmailService } from '@/email/email.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { User } from '@prisma/client';
import { OAuth2Client } from 'google-auth-library';

@Injectable()
export class AuthService {
  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
    private prisma: PrismaService,
    private emailService: EmailService,
  ) {}

  async validateUser(email: string, password: string): Promise<any> {
    const user = await this.prisma.raw.user.findUnique({
      where: {
        email,
      },
    });
    if (
      user &&
      user.password &&
      (await bcrypt.compare(password, user.password))
    ) {
      const { password, ...result } = user;
      return result;
    }

    return null;
  }

  async login(user: any) {
    const payload = { sub: user.id, email: user.email };

    await this.prisma.activeToken.deleteMany({
      where: { userId: user.id },
    });

    const token = this.jwtService.sign(payload);

    await this.prisma.activeToken.create({
      data: {
        userId: user.id,
        token: token,
      },
    });

    return {
      status: true,
      token: token,
    };
  }

  private googleClient = new OAuth2Client();
  private readonly logger = new Logger('GoogleAuth');

  async loginWithGoogle(credential: string) {
    const clientId = this.configService.get<string>('GOOGLE_CLIENT_ID');
    if (!clientId) {
      throw new Error('GOOGLE_CLIENT_ID is not defined in environment variables');
    }

    let payload;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch (error) {
      // Penyebab umum: GOOGLE_CLIENT_ID backend != VITE_GOOGLE_CLIENT_ID frontend, atau token kedaluwarsa.
      this.logger.warn(
        `Verifikasi ID token gagal (audience=${clientId}): ${error instanceof Error ? error.message : error}`,
      );
      throw new UnauthorizedException('Token Google tidak valid');
    }
    this.logger.log(`Token valid untuk ${payload?.email}`);

    if (!payload?.email || !payload.email_verified) {
      throw new UnauthorizedException('Email Google belum terverifikasi');
    }

    const profile = {
      username: payload.name || payload.email,
      photo: payload.picture ?? null,
    };

    const existing = await this.prisma.user.findUnique({
      where: { email: payload.email },
      include: { userRole: { include: { role: true } } },
    });

    let userId: number;
    if (existing) {
      const isCustomer = existing.userRole.some((ur) => ur.role.name === 'customer');
      if (!isCustomer) {
        this.logger.warn(`${payload.email} ditolak: terdaftar sebagai pengelola toko`);
        throw new ForbiddenException(
          'Email ini terdaftar sebagai pengelola toko, silakan login dengan password.',
        );
      }
      await this.prisma.user.update({ where: { id: existing.id }, data: profile });
      userId = existing.id;
    } else {
      const role = await this.prisma.role.findUnique({ where: { name: 'customer' } });
      if (!role) {
        throw new Error('Role customer belum dibuat (jalankan migrasi/seed)');
      }
      const created = await this.prisma.user.create({
        data: {
          email: payload.email,
          ...profile,
          verifiedAt: new Date(),
          userRole: { create: { roleId: role.id } },
        },
      });
      userId = created.id;
      this.logger.log(`Akun customer baru dibuat: ${payload.email} (id=${userId})`);
    }

    return this.login({ id: userId, email: payload.email });
  }

  async updateProfil(userId: number, dto: { nomor_hp: string }) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { nomor_hp: dto.nomor_hp },
    });
  }

  async getProfile(user: User) {
    const fullUser = await this.prisma.user.findUnique({
      where: {
        id: user.id,
      },
      include: {
        pemilikToko: true,
        userRole: {
          select: {
            role: {
              select: {
                name: true,
                rolePermissions: {
                  select: {
                    permission: {
                      select: {
                        name: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (fullUser) {
      const { password, ...result } = fullUser;

      const credential = await this.prisma.raw.user.findUnique({
        where: { id: user.id },
        select: { password: true },
      });

      const primaryUserRole =
        fullUser.userRole.length > 0 ? fullUser.userRole[0] : null;

      const primaryRoleName = primaryUserRole
        ? primaryUserRole.role.name
        : null;

      // Pengingat password awal hanya untuk non-admin.
      const mustChangePassword =
        primaryRoleName !== 'admin' &&
        !!credential?.password &&
        !fullUser.passwordChangedAt;

      let tokoData: any = null;

      if (primaryRoleName === 'client' && fullUser.pemilikToko) {
        const toko = await this.prisma.toko.findUnique({
          where: {
            id: fullUser.pemilikToko.tokoId, // Mengambil tokoId dari relasi PemilikToko
          },
        });
        tokoData = toko;
      }

      const roles = primaryUserRole
        ? {
            name: primaryRoleName,
            rolePermissions: primaryUserRole.role.rolePermissions.map(
              (rp) => rp.permission.name,
            ),
          }
        : [];

      return {
        ...result,
        toko: tokoData, // Tambahkan data toko ke hasil
        roles,
        mustChangePassword,
      };
    }

    return null;
  }

  async logout(token: string): Promise<void> {
    await this.prisma.activeToken.deleteMany({
      where: {
        token: token,
      },
    });
  }

  async updateAkun(userId: number, dto: { nama: string }) {
    const pemilik = await this.prisma.pemilikToko.findUnique({
      where: { userId },
    });

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { username: dto.nama },
      }),
      ...(pemilik
        ? [
            this.prisma.pemilikToko.update({
              where: { id: pemilik.id },
              data: { nama: dto.nama },
            }),
          ]
        : []),
    ]);
  }

  async changePassword(
    id: number,
    changePasswordDto: ChangePasswordDto,
  ): Promise<void> {
    // Klien biasa menyembunyikan kolom password, jadi baca lewat raw.
    const user = await this.prisma.raw.user.findUnique({
      where: { id },
    });

    if (!user || !user.password) {
      throw new BadRequestException(
        'Akun ini masuk dengan Google dan tidak memiliki password.',
      );
    }

    const isPasswordValid = await bcrypt.compare(
      changePasswordDto.currentPassword,
      user.password,
    );
    if (!isPasswordValid) {
      throw new BadRequestException('Password saat ini salah.');
    }

    if (changePasswordDto.currentPassword === changePasswordDto.newPassword) {
      throw new BadRequestException(
        'Password baru harus berbeda dari password saat ini.',
      );
    }

    const hashedNewPassword = await bcrypt.hash(
      changePasswordDto.newPassword,
      10,
    );

    await this.prisma.user.update({
      where: { id },
      data: { password: hashedNewPassword, passwordChangedAt: new Date() },
    });
  }
}
