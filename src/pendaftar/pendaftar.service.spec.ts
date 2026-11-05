import { Test, TestingModule } from '@nestjs/testing';
import { PendaftarService } from './pendaftar.service';
import { PrismaService } from '@/prisma/prisma.service';
import { EmailService } from '@/email/email.service';
import { BadRequestException, ConflictException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

jest.mock('bcrypt');

describe('PendaftarService', () => {
  let service: PendaftarService;
  let emailService: jest.Mocked<EmailService>;

  const mockTransactionPrisma = {
    user: {
      create: jest.fn(),
    },
    role: {
      findUnique: jest.fn(),
    },
    userRole: {
      create: jest.fn(),
    },
    toko: {
      create: jest.fn(),
    },
    cabangToko: {
      create: jest.fn(),
    },
    pemilikToko: {
      create: jest.fn(),
    },
    pendaftar: {
      update: jest.fn(),
    },
  };

  const mockPrismaService = {
    user: {
      findFirst: jest.fn(),
    },
    pendaftar: {
      findFirst: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    toko: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn().mockImplementation((arg) => {
      if (typeof arg === 'function') {
        return arg(mockTransactionPrisma);
      }
      return Promise.all(arg);
    }),
  };

  const mockEmailService = {
    sendAcceptNotification: jest.fn(),
    sendRejectNotification: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PendaftarService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: EmailService, useValue: mockEmailService },
      ],
    }).compile();

    service = module.get<PendaftarService>(PendaftarService);
    emailService = module.get(EmailService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    const createDto = {
      email: 'pendaftar@example.com',
      nama_pemilik: 'Budi Pemilik',
      nama_toko: 'Toko Baru',
      nib: '987654321',
    };

    it('should successfully submit registration', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue(null);
      mockPrismaService.pendaftar.findFirst.mockResolvedValue(null);
      mockPrismaService.pendaftar.create.mockResolvedValue({ id: 1, ...createDto });

      const result = await service.create(createDto);

      expect(result).toEqual({
        message: 'Pendaftaran berhasil dikirim dan sedang menunggu verifikasi.',
      });
      expect(mockPrismaService.user.findFirst).toHaveBeenCalledWith({
        where: { email: createDto.email },
      });
      expect(mockPrismaService.pendaftar.findFirst).toHaveBeenCalledWith({
        where: { email: createDto.email },
      });
      expect(mockPrismaService.pendaftar.create).toHaveBeenCalledWith({
        data: {
          nib: createDto.nib,
          nama_pemilik: createDto.nama_pemilik,
          nama_toko: createDto.nama_toko,
          email: createDto.email,
          status: 'menunggu',
        },
      });
    });

    it('should throw ConflictException if user email already exists', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue({ id: 1, email: createDto.email });
      mockPrismaService.pendaftar.findFirst.mockResolvedValue(null);

      await expect(service.create(createDto)).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException if pendaftar email already exists', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue(null);
      mockPrismaService.pendaftar.findFirst.mockResolvedValue({ id: 2, email: createDto.email, status: 'menunggu' });

      await expect(service.create(createDto)).rejects.toThrow(ConflictException);
    });

    it('should allow a rejected registrant to register again', async () => {
      mockPrismaService.user.findFirst.mockResolvedValue(null);
      mockPrismaService.pendaftar.findFirst.mockResolvedValue({ id: 2, email: createDto.email, status: 'ditolak' });

      await service.create(createDto);

      expect(mockPrismaService.pendaftar.delete).toHaveBeenCalledWith({ where: { id: 2 } });
      expect(mockPrismaService.pendaftar.create).toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('should return paginated data and metadata', async () => {
      const query = { page: 1, limit: 10, search: 'Budi', status: ['menunggu'] as any };
      const mockList = [{ id: 1, nama_pemilik: 'Budi' }];
      const mockCount = 1;

      mockPrismaService.pendaftar.findMany.mockResolvedValue(mockList);
      mockPrismaService.pendaftar.count.mockResolvedValue(mockCount);

      const result = await service.findAll(query);

      expect(result).toEqual({
        data: mockList,
        meta: {
          page: 1,
          limit: 10,
          totalData: 1,
          totalPages: 1,
        },
      });

      expect(mockPrismaService.pendaftar.findMany).toHaveBeenCalledWith({
        skip: 0,
        take: 10,
        where: {
          status: { in: ['menunggu'] },
          OR: [
            { nama_pemilik: { contains: 'Budi' } },
            { email: { contains: 'Budi' } },
            { nama_toko: { contains: 'Budi' } },
          ],
        },
        orderBy: { createdAt: 'desc' },
      });
    });
  });

  describe('findOne', () => {
    it('should return pendaftar if found', async () => {
      const mockPendaftar = { id: 1, email: 'test@example.com' };
      mockPrismaService.pendaftar.findUnique.mockResolvedValue(mockPendaftar);

      const result = await service.findOne(1);
      expect(result).toEqual(mockPendaftar);
      expect(mockPrismaService.pendaftar.findUnique).toHaveBeenCalledWith({ where: { id: 1 } });
    });

    it('should throw Error if not found', async () => {
      mockPrismaService.pendaftar.findUnique.mockResolvedValue(null);

      await expect(service.findOne(1)).rejects.toThrow('Data pendaftar tidak ditemukan.');
    });
  });

  describe('update', () => {
    const mockPendaftar = {
      id: 5,
      email: 'pendaftar@example.com',
      nama_pemilik: 'Budi',
      nama_toko: 'Toko Budi',
      nib: '12345',
      status: 'menunggu',
      createdAt: new Date('2026-11-05T03:00:00Z'),
    };

    it('should accept, create account in one transaction, and email NIB+date password', async () => {
      mockPrismaService.pendaftar.findUnique.mockResolvedValue(mockPendaftar);
      mockPrismaService.user.findFirst.mockResolvedValue(null);
      mockPrismaService.toko.findUnique.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashedPassword');

      const mockUser = { id: 10, email: 'pendaftar@example.com' };
      const mockRole = { id: 2, name: 'client' };
      const mockToko = { id: 20, nama_toko: 'Toko Budi' };

      mockTransactionPrisma.user.create.mockResolvedValue(mockUser);
      mockTransactionPrisma.role.findUnique.mockResolvedValue(mockRole);
      mockTransactionPrisma.toko.create.mockResolvedValue(mockToko);

      const result = await service.update(5, { status: 'diterima' });

      expect(result).toEqual({ message: 'Pendaftar diterima dan data akun telah dikirim ke email.' });
      expect(bcrypt.hash).toHaveBeenCalledWith('1234505112026', 10);
      expect(mockPrismaService.pendaftar.update).not.toHaveBeenCalled();
      expect(mockTransactionPrisma.pendaftar.update).toHaveBeenCalledWith({
        where: { id: 5 },
        data: { status: 'diterima', catatan: null },
      });
      expect(mockTransactionPrisma.user.create).toHaveBeenCalledWith({
        data: {
          email: mockPendaftar.email,
          username: mockPendaftar.email,
          password: 'hashedPassword',
        },
      });
      expect(mockTransactionPrisma.userRole.create).toHaveBeenCalledWith({
        data: { userId: mockUser.id, roleId: mockRole.id },
      });
      expect(mockTransactionPrisma.toko.create).toHaveBeenCalledWith({
        data: { nama_toko: mockPendaftar.nama_toko, nib: mockPendaftar.nib, slug: 'toko-budi' },
      });
      expect(mockTransactionPrisma.cabangToko.create).toHaveBeenCalledWith({
        data: {
          nama_cabang: mockPendaftar.nama_toko,
          tokoId: mockToko.id,
          tipe: 'primer',
          status: 'aktif',
        },
      });
      expect(mockTransactionPrisma.pemilikToko.create).toHaveBeenCalledWith({
        data: {
          nama: mockPendaftar.nama_pemilik,
          jabatan: 'Owner',
          userId: mockUser.id,
          tokoId: mockToko.id,
        },
      });
      expect(emailService.sendAcceptNotification).toHaveBeenCalledWith(
        mockPendaftar,
        mockUser.email,
        '1234505112026',
      );
    });

    it('should not touch status when the role is missing', async () => {
      mockPrismaService.pendaftar.findUnique.mockResolvedValue(mockPendaftar);
      mockPrismaService.user.findFirst.mockResolvedValue(null);
      mockPrismaService.toko.findUnique.mockResolvedValue(null);
      mockTransactionPrisma.role.findUnique.mockResolvedValue(null);

      await expect(service.update(5, { status: 'diterima' })).rejects.toThrow(ConflictException);
      expect(mockTransactionPrisma.pendaftar.update).not.toHaveBeenCalled();
      expect(mockPrismaService.pendaftar.update).not.toHaveBeenCalled();
    });

    it('should reject with a note and email that note', async () => {
      mockPrismaService.pendaftar.findUnique.mockResolvedValue(mockPendaftar);
      const catatan = 'NIB tidak terdaftar di OSS.';

      const result = await service.update(5, { status: 'ditolak', catatan: `  ${catatan} ` });

      expect(result).toEqual({ message: 'Pendaftar telah ditolak dan email pemberitahuan terkirim.' });
      expect(mockPrismaService.pendaftar.update).toHaveBeenCalledWith({
        where: { id: 5 },
        data: { status: 'ditolak', catatan },
      });
      expect(emailService.sendRejectNotification).toHaveBeenCalledWith(mockPendaftar, catatan);
    });

    it('should refuse to reject without a note', async () => {
      mockPrismaService.pendaftar.findUnique.mockResolvedValue(mockPendaftar);

      await expect(service.update(5, { status: 'ditolak', catatan: '   ' })).rejects.toThrow(BadRequestException);
      expect(mockPrismaService.pendaftar.update).not.toHaveBeenCalled();
    });

    it('should refuse to process a registrant that is no longer pending', async () => {
      mockPrismaService.pendaftar.findUnique.mockResolvedValue({ ...mockPendaftar, status: 'diterima' });

      await expect(service.update(5, { status: 'diterima' })).rejects.toThrow(BadRequestException);
      expect(mockTransactionPrisma.user.create).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('should find and delete pendaftar', async () => {
      const mockPendaftar = { id: 1, email: 'test@example.com' };
      mockPrismaService.pendaftar.findUnique.mockResolvedValue(mockPendaftar);

      await service.remove(1);

      expect(mockPrismaService.pendaftar.delete).toHaveBeenCalledWith({ where: { id: 1 } });
    });
  });
});
