import { Controller, Get, Post, Body, Patch, Param, Delete, Request } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { KeranjangService } from './keranjang.service';
import { CreateKeranjangDto } from './dto/create-keranjang.dto';
import { UpdateKeranjangDto } from './dto/update-keranjang.dto';
import { HasRoles } from '@/auth/decorators/roles.decorator';

@ApiBearerAuth('JWT-auth')
@HasRoles('customer')
@Controller('api/keranjang')
export class KeranjangController {
  constructor(private readonly keranjangService: KeranjangService) {}

  @Post()
  create(@Request() req: any, @Body() dto: CreateKeranjangDto) {
    return this.keranjangService.create(req.user.id, dto);
  }

  @Get()
  findAll(@Request() req: any) {
    return this.keranjangService.findAll(req.user.id);
  }

  @Patch(':id')
  update(@Request() req: any, @Param('id') id: string, @Body() dto: UpdateKeranjangDto) {
    return this.keranjangService.update(req.user.id, +id, dto);
  }

  @Delete(':id')
  remove(@Request() req: any, @Param('id') id: string) {
    return this.keranjangService.remove(req.user.id, +id);
  }
}
