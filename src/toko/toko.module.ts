import { Module } from '@nestjs/common';
import { TokoService } from './toko.service';
import { TokoController } from './toko.controller';
import { PrismaModule } from '@/prisma/prisma.module';
import { EmailModule } from '@/email/email.module';

@Module({
  imports: [PrismaModule, EmailModule],
  controllers: [TokoController],
  providers: [TokoService],
})
export class TokoModule {}
