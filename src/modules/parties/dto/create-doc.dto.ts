import { trimLowercase, trimUppercase } from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';
import { BusinessDocumentTypeEnum } from '../enums/document.enum';

export class CreateDocDto {
  @ApiProperty({
    enum: BusinessDocumentTypeEnum,
    example: BusinessDocumentTypeEnum.PAN_CARD,
    description: 'Type of verification document.',
  })
  @Transform(trimLowercase)
  @IsEnum(BusinessDocumentTypeEnum)
  documentType!: BusinessDocumentTypeEnum;

  @ApiProperty({ example: 'ABCDE1234F', maxLength: 64 })
  @Transform(trimUppercase)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  documentNumber!: string;

  @ApiProperty({
    example: 'https://cdn.example.com/documents/pan-card.pdf',
    maxLength: 2048,
  })
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  documentUrl!: string;

  @ApiPropertyOptional({
    example: '2030-12-31T00:00:00.000Z',
    description: 'Optional ISO 8601 expiry date.',
  })
  @IsOptional()
  @IsDateString()
  expiryDate?: string;
}
