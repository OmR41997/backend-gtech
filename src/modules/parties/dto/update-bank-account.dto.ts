import { trimCollapseSpaces } from '@common/utils/trim.util';
import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { CreateBankAccountDto } from './create-bank-account.dto';

export class UpdateBankAccountDto extends PartialType(CreateBankAccountDto) {
  @ApiPropertyOptional({
    example: 'BNK-01HZY...',
    description:
      'Existing bank account ID (public BNK ID or ObjectId) to update. Omit to add a new bank account.',
  })
  @IsOptional()
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  id?: string;
}
