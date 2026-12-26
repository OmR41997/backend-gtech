import {
  normalizeContactValue,
  toBoolean,
  trimLowercase,
} from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ContactTypeEnum } from '../enums/party.enum';

export class CreateContactDto {
  @ApiProperty({
    enum: ContactTypeEnum,
    example: ContactTypeEnum.PHONE,
    description: 'Type of contact detail.',
  })
  @Transform(trimLowercase)
  @IsEnum(ContactTypeEnum)
  contactType!: ContactTypeEnum;

  @ApiProperty({ example: '+919876543210', maxLength: 254 })
  @Transform(normalizeContactValue)
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  value!: string;

  @ApiPropertyOptional({ example: true, default: false })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isPrimary?: boolean;
}
