import { StatusEnum } from '@common/enums/status.enum';
import { trimLowercase } from '@common/utils/trim.util';
import { UpdateOrganizationDto } from '@module/organizations/dto/update-organization.dto';
import { UpdateAddressDto } from '@module/parties/dto/update-address.dto';
import { UpdateBankAccountDto } from '@module/parties/dto/update-bank-account.dto';
import { UpdateContactDto } from '@module/parties/dto/update-contact.dto';
import { UpdateDocDto } from '@module/parties/dto/update-doc.dto';
import { UpdatePartyDto } from '@module/parties/dto/update-party.dto';
import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CreateUserDto } from './create-user.dto';

export class UpdateUserDto extends PartialType(
  OmitType(CreateUserDto, [
    'password',
    'party',
    'organization',
    'addresses',
    'contacts',
    'bankAccounts',
    'documents',
  ] as const),
) {
  @ApiPropertyOptional({ example: 'NewAdmin@123', minLength: 8, maxLength: 128 })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;

  @ApiPropertyOptional({
    enum: StatusEnum,
    example: StatusEnum.ACTIVE,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(StatusEnum)
  status?: StatusEnum;

  @ApiPropertyOptional({
    type: UpdatePartyDto,
    description:
      'Partial party profile details. Updates the linked party when present or creates one when missing.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdatePartyDto)
  party?: UpdatePartyDto;

  @ApiPropertyOptional({
    type: UpdateOrganizationDto,
    description:
      'Partial organization details (including status for admin updates). Updates the linked organization when present or creates one when missing.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateOrganizationDto)
  organization?: UpdateOrganizationDto;

  @ApiPropertyOptional({
    type: [UpdateAddressDto],
    description:
      'Addresses to upsert on the user party. Include id to update an existing address; omit id to add a new one.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateAddressDto)
  addresses?: UpdateAddressDto[];

  @ApiPropertyOptional({
    type: [UpdateContactDto],
    description:
      'Contacts to upsert on the user party. Include id to update an existing contact; omit id to add a new one.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateContactDto)
  contacts?: UpdateContactDto[];

  @ApiPropertyOptional({
    type: [UpdateBankAccountDto],
    description:
      'Bank accounts to upsert on the user party. Include id to update an existing bank account; omit id to add a new one.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateBankAccountDto)
  bankAccounts?: UpdateBankAccountDto[];

  @ApiPropertyOptional({
    type: [UpdateDocDto],
    description:
      'Documents to upsert on the user party. Include id to update an existing document; omit id to add a new one.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateDocDto)
  documents?: UpdateDocDto[];
}
