import {
  toBoolean,
  trimCollapseSpaces,
  trimLowercase,
  trimUppercase,
} from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { BankAccountTypeEnum } from '../enums/bank.enum';

export class CreateBankAccountDto {
  @ApiProperty({ example: 'Acme Corporation Pvt Ltd', maxLength: 150 })
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  accountHolderName!: string;

  @ApiProperty({ example: 'HDFC Bank', maxLength: 150 })
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  bankName!: string;

  @ApiProperty({
    example: '123456789012',
    description:
      'Plain bank account number. Encrypted and masked (last 4 digits) behind the scenes.',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  @MaxLength(34)
  @Matches(/^[A-Za-z0-9]+$/, {
    message: 'accountNumber must contain only letters and digits.',
  })
  accountNumber!: string;

  @ApiProperty({ example: 'HDFC0001234', maxLength: 11 })
  @Transform(trimUppercase)
  @IsString()
  @IsNotEmpty()
  @Matches(/^[A-Z]{4}0[A-Z0-9]{6}$/, {
    message: 'ifscCode must be a valid 11-character IFSC code.',
  })
  ifscCode!: string;

  @ApiProperty({ example: 'MG Road Branch', maxLength: 150 })
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  branchName!: string;

  @ApiPropertyOptional({
    enum: BankAccountTypeEnum,
    default: BankAccountTypeEnum.CURRENT,
    example: BankAccountTypeEnum.CURRENT,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(BankAccountTypeEnum)
  accountType?: BankAccountTypeEnum;

  @ApiPropertyOptional({ example: true, default: false })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isPrimary?: boolean;
}
