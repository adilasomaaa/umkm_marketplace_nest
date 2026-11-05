import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class UpdateAkunDto {
  @ApiProperty({ example: 'Budi Santoso', description: 'nama pengguna' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'nama tidak boleh kosong' })
  @MaxLength(100, { message: 'nama maksimal 100 karakter' })
  nama: string;
}
