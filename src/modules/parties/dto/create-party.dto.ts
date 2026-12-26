import {
  trimCollapseSpaces,
  trimLowercase,
  trimOptional,
} from '@common/utils/trim.util';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PartyTypeEnum } from '../enums/party.enum';
import { CreateAddressDto } from './create-address.dto';
import { CreateBankAccountDto } from './create-bank-account.dto';
import { CreateContactDto } from './create-contact.dto';
import { CreateDocDto } from './create-doc.dto';

export class PartyInfoDto {
  @ApiProperty({
    enum: PartyTypeEnum,
    example: PartyTypeEnum.BUSINESS,
    description: 'Whether the party is an individual or a business.',
  })
  @Transform(trimLowercase)
  @IsEnum(PartyTypeEnum)
  partyType!: PartyTypeEnum;

  @ApiProperty({ example: 'Acme Corp', maxLength: 150 })
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  displayName!: string;

  @ApiPropertyOptional({
    example: 'Acme Corporation Pvt Ltd',
    maxLength: 200,
    description: 'Optional legal name. Defaults to displayName when omitted.',
  })
  @IsOptional()
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  legalName?: string;

  @ApiPropertyOptional({
    example: 'https://cdn.example.com/avatars/acme.png',
    maxLength: 2048,
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  imageUrl?: string;
}

export class CreatePartyDto extends PartyInfoDto {
  @ApiPropertyOptional({ type: [CreateAddressDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateAddressDto)
  addresses?: CreateAddressDto[];

  @ApiPropertyOptional({ type: [CreateContactDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateContactDto)
  contacts?: CreateContactDto[];

  @ApiPropertyOptional({ type: [CreateBankAccountDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateBankAccountDto)
  bankAccounts?: CreateBankAccountDto[];

  @ApiPropertyOptional({ type: [CreateDocDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateDocDto)
  documents?: CreateDocDto[];
}
