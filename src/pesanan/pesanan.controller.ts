import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Request } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { HasRoles } from '@/auth/decorators/roles.decorator';
import { ApiResponse } from '@/common/helpers/api-response.helper';
import { PesananService } from './pesanan.service';
import {
  BeliLangsungDto,
  CreatePesananDto,
  CreateUlasanPesananDto,
  QueryPesananDto,
  QueryStatistikPesananDto,
  UpdateStatusPesananDto,
} from './dto/pesanan.dto';

@ApiTags('Pesanan')
@ApiBearerAuth('JWT-auth')
@Controller('api/pesanan')
export class PesananController {
  constructor(private readonly pesananService: PesananService) {}

  // ----- Customer -----

  @HasRoles('customer')
  @Post()
  async create(@Request() req: any, @Body() dto: CreatePesananDto) {
    const data = await this.pesananService.create(req.user.id, dto);
    return ApiResponse.successWithData('Pesanan berhasil dibuat', data);
  }

  @HasRoles('customer')
  @Post('langsung')
  async beliLangsung(@Request() req: any, @Body() dto: BeliLangsungDto) {
    const data = await this.pesananService.beliLangsung(req.user.id, dto);
    return ApiResponse.successWithData('Pesanan berhasil dibuat', data);
  }

  @HasRoles('customer')
  @Get('saya')
  async findMine(@Request() req: any, @Query() query: QueryPesananDto) {
    const result = await this.pesananService.findMine(req.user.id, query);
    return ApiResponse.successWithPaginate('Data pesanan berhasil diambil', result.data, result.meta);
  }

  @HasRoles('customer')
  @Get('saya/:kode')
  async findMineByKode(@Request() req: any, @Param('kode') kode: string) {
    const data = await this.pesananService.findMineByKode(req.user.id, kode);
    return ApiResponse.successWithData('Data pesanan berhasil diambil', data);
  }

  @HasRoles('customer')
  @Patch('saya/:kode/batal')
  async cancelMine(@Request() req: any, @Param('kode') kode: string) {
    await this.pesananService.cancelMine(req.user.id, kode);
    return ApiResponse.success('Pesanan berhasil dibatalkan');
  }

  @HasRoles('customer')
  @Post('item/:itemId/ulasan')
  async createUlasan(
    @Request() req: any,
    @Param('itemId', ParseIntPipe) itemId: number,
    @Body() dto: CreateUlasanPesananDto,
  ) {
    await this.pesananService.createUlasan(req.user, itemId, dto);
    return ApiResponse.success('Ulasan berhasil dikirim dan menunggu persetujuan toko');
  }

  // ----- Pemilik toko -----

  @HasRoles('client')
  @Get('toko')
  async findForToko(@Request() req: any, @Query() query: QueryPesananDto) {
    const result = await this.pesananService.findForToko(req.user.id, query);
    return ApiResponse.successWithPaginate('Data pesanan berhasil diambil', result.data, result.meta);
  }

  // ----- Admin platform (hanya baca) -----

  @HasRoles('admin')
  @Get('admin')
  async findForAdmin(@Query() query: QueryPesananDto) {
    const result = await this.pesananService.findForAdmin(query);
    return ApiResponse.successWithPaginate('Data pesanan berhasil diambil', result.data, result.meta);
  }

  @HasRoles('admin')
  @Get('admin/statistik')
  async statistikAdmin(@Query() query: QueryStatistikPesananDto) {
    const data = await this.pesananService.statistikAdmin(query);
    return ApiResponse.successWithData('Statistik pesanan berhasil diambil', data);
  }

  @HasRoles('client')
  @Get('toko/statistik')
  async statistikToko(@Request() req: any, @Query() query: QueryStatistikPesananDto) {
    const data = await this.pesananService.statistikToko(req.user.id, query);
    return ApiResponse.successWithData('Statistik pesanan berhasil diambil', data);
  }

  @HasRoles('client')
  @Patch('toko/:id/status')
  async updateStatus(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStatusPesananDto,
  ) {
    await this.pesananService.updateStatusForToko(req.user.id, id, dto.status);
    return ApiResponse.success('Status pesanan berhasil diperbarui');
  }
}
