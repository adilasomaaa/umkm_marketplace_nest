import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { StatusPesanan } from '@prisma/client';
import { PaginationQueryDto } from '@/common/dto/pagination-query.dto';

export class CreatePesananDto {
  @ApiProperty({ example: [1, 2], description: 'id item keranjang yang dipesan (satu toko)' })
  @IsArray()
  @ArrayNotEmpty({ message: 'pilih minimal satu produk' })
  @IsInt({ each: true })
  keranjangIds: number[];

  @ApiPropertyOptional({ example: 'Tolong dibungkus rapi' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  catatan?: string;
}

export class BeliLangsungDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  produkId: number;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  quantiti: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  catatan?: string;
}

export class QueryPesananDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: StatusPesanan })
  @IsOptional()
  @IsEnum(StatusPesanan)
  status?: StatusPesanan;

  @ApiPropertyOptional({ description: 'Filter toko (hanya dipakai endpoint admin)' })
  @IsOptional()
  @IsInt()
  tokoId?: number;

  @ApiPropertyOptional({ example: '2026-11-01', description: 'Tanggal mulai (YYYY-MM-DD, inklusif)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'dari harus berformat YYYY-MM-DD' })
  dari?: string;

  @ApiPropertyOptional({ example: '2026-11-30', description: 'Tanggal akhir (YYYY-MM-DD, inklusif)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'sampai harus berformat YYYY-MM-DD' })
  sampai?: string;
}

export class QueryStatistikPesananDto {
  @ApiPropertyOptional({ description: 'Filter toko (hanya dipakai endpoint admin)' })
  @IsOptional()
  @IsInt()
  tokoId?: number;

  @ApiPropertyOptional({ example: '2026-11-01' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'dari harus berformat YYYY-MM-DD' })
  dari?: string;

  @ApiPropertyOptional({ example: '2026-11-30' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'sampai harus berformat YYYY-MM-DD' })
  sampai?: string;
}

export class UpdateStatusPesananDto {
  @ApiProperty({ enum: StatusPesanan })
  @IsEnum(StatusPesanan, { message: 'status pesanan tidak valid' })
  status: StatusPesanan;
}

export class CreateUlasanPesananDto {
  @ApiProperty({ example: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  nilai: number;

  @ApiPropertyOptional({ example: 'Produknya bagus' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  komentar?: string;
}
