import { Module } from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import { PesananController } from './pesanan.controller';
import { PesananService } from './pesanan.service';

@Module({
  imports: [PrismaModule],
  controllers: [PesananController],
  providers: [PesananService],
})
export class PesananModule {}
