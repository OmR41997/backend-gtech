import {
  toBoolean,
  trimCollapseSpaces,
  trimLowercase,
  trimOptional,
  trimUppercase,
} from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AddressTypeEnum } from '../enums/party.enum';

export class CreateAddressDto {
  @ApiProperty({
    enum: AddressTypeEnum,
    example: AddressTypeEnum.REGISTERED,
    description: 'Type of address.',
  })
  @Transform(trimLowercase)
  @IsEnum(AddressTypeEnum)
  addressType!: AddressTypeEnum;

  @ApiProperty({ example: '123 MG Road', maxLength: 200 })
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  addressLine1!: string;

  @ApiPropertyOptional({ example: 'Floor 4, Suite 402', maxLength: 200 })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(200)
  addressLine2?: string;

  @ApiPropertyOptional({ example: 'Near Metro Station', maxLength: 150 })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(150)
  landmark?: string;

  @ApiProperty({ example: 'Bengaluru', maxLength: 100 })
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  city!: string;

  @ApiProperty({ example: 'Karnataka', maxLength: 100 })
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  state!: string;

  @ApiProperty({ example: 'India', maxLength: 100 })
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  country!: string;

  @ApiProperty({ example: '560001', maxLength: 20 })
  @Transform(trimUppercase)
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  postalCode!: string;

  @ApiPropertyOptional({ example: 12.9716, minimum: -90, maximum: 90 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 77.5946, minimum: -180, maximum: 180 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ example: true, default: false })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isPrimary?: boolean;
}
