import { IsNotEmpty, IsNumber, IsOptional, Min } from 'class-validator';

export class CreateKeranjangDto {
  // Tidak dipakai lagi (toko diambil dari produk); dibiarkan opsional untuk kompatibilitas.
  @IsOptional()
  @IsNumber()
  tokoId?: number;

  @IsNotEmpty()
  @IsNumber()
  produkId: number;

  @IsNotEmpty()
  @IsNumber()
  @Min(1)
  quantiti: number;
}
