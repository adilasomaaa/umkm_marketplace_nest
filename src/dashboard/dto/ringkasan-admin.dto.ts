import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional } from 'class-validator';

export class RingkasanAdminQueryDto {
  @ApiPropertyOptional({ enum: [7, 30, 90], default: 30, description: 'Periode dalam hari terakhir' })
  @IsOptional()
  @IsInt()
  @IsIn([7, 30, 90], { message: 'hari harus 7, 30, atau 90' })
  hari: number = 30;
}
