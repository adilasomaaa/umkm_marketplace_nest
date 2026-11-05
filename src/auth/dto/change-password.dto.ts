import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @ApiProperty({ example: 'passwordLama', description: 'password saat ini' })
  @IsNotEmpty({ message: 'password saat ini wajib diisi' })
  @IsString()
  currentPassword: string;

  @ApiProperty({ example: 'passwordBaru123', description: 'password baru' })
  @IsString()
  @MinLength(8, { message: 'password baru minimal 8 karakter' })
  @MaxLength(72, { message: 'password baru maksimal 72 karakter' })
  newPassword: string;
}
