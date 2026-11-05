import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, Matches } from 'class-validator';

export class UpdateProfilDto {
  @ApiProperty({ example: '081234567890', description: 'nomor HP/WhatsApp customer' })
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s-]/g, '') : value))
  @IsNotEmpty({ message: 'nomor HP tidak boleh kosong' })
  @Matches(/^(\+62|62|0)8\d{7,12}$/, { message: 'nomor HP tidak valid (contoh: 081234567890)' })
  nomor_hp: string;
}
