import { trimCollapseSpaces, trimLowercase } from '@common/utils/trim.util';
import { OrganizationInfoDto } from '@module/organizations/dto/create-organization.dto';
import { CreateAddressDto } from '@module/parties/dto/create-address.dto';
import { CreateBankAccountDto } from '@module/parties/dto/create-bank-account.dto';
import { CreateContactDto } from '@module/parties/dto/create-contact.dto';
import { CreateDocDto } from '@module/parties/dto/create-doc.dto';
import { PartyInfoDto } from '@module/parties/dto/create-party.dto';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { UserRoleInputDto } from './user-role-input.dto';

export class CreateUserDto {
  @ApiProperty({ example: 'vendor@billing.com', maxLength: 254 })
  @Transform(trimLowercase)
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ example: 'Admin@123', minLength: 8, maxLength: 128 })
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional({
    example: 'Om Rathore',
    maxLength: 150,
    description:
      'Optional display name shorthand. Automatically used to build the linked party when party is omitted.',
  })
  @IsOptional()
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({
    type: UserRoleInputDto,
    description:
      'Role information using roleCode and optional name. Role IDs are resolved or generated behind the scenes.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => UserRoleInputDto)
  role?: UserRoleInputDto;

  @ApiPropertyOptional({
    type: PartyInfoDto,
    description:
      'Party profile details. Party ID and user/organization references are linked behind the scenes.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => PartyInfoDto)
  party?: PartyInfoDto;

  @ApiPropertyOptional({
    type: OrganizationInfoDto,
    description:
      'Organization details. Organization ID, code fallback, and references are linked behind the scenes.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => OrganizationInfoDto)
  organization?: OrganizationInfoDto;

  @ApiPropertyOptional({
    type: [CreateAddressDto],
    description:
      'Addresses linked automatically to the created party behind the scenes.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateAddressDto)
  addresses?: CreateAddressDto[];

  @ApiPropertyOptional({
    type: [CreateContactDto],
    description:
      'Contacts linked automatically to the created party behind the scenes.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateContactDto)
  contacts?: CreateContactDto[];

  @ApiPropertyOptional({
    type: [CreateBankAccountDto],
    description:
      'Bank accounts encrypted and linked automatically to the created party behind the scenes.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateBankAccountDto)
  bankAccounts?: CreateBankAccountDto[];

  @ApiPropertyOptional({
    type: [CreateDocDto],
    description:
      'Verification documents linked automatically to the created party behind the scenes.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateDocDto)
  documents?: CreateDocDto[];
}
