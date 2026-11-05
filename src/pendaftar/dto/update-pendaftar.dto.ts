import { ApiProperty } from '@nestjs/swagger';
import {
  IsIn,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class UpdatePendaftarDto {
  @ApiProperty({ enum: ['diterima', 'ditolak'] })
  @IsIn(['diterima', 'ditolak'], {
    message: 'status harus diterima atau ditolak',
  })
  status: 'diterima' | 'ditolak';

  @ApiProperty({ required: false, description: 'Wajib jika status ditolak' })
  @ValidateIf((o: UpdatePendaftarDto) => o.status === 'ditolak')
  @IsNotEmpty({ message: 'catatan penolakan wajib diisi' })
  @IsString()
  @MinLength(10, { message: 'catatan penolakan minimal 10 karakter' })
  @MaxLength(1000, { message: 'catatan penolakan maksimal 1000 karakter' })
  catatan?: string;
}
