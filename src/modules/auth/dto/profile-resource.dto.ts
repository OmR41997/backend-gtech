import { BadRequestException } from '@nestjs/common';
import { UpdateAddressDto } from '@module/parties/dto/update-address.dto';
import { UpdateBankAccountDto } from '@module/parties/dto/update-bank-account.dto';
import { UpdateContactDto } from '@module/parties/dto/update-contact.dto';
import { UpdateDocDto } from '@module/parties/dto/update-doc.dto';
import { OmitType } from '@nestjs/swagger';
import { type ClassConstructor, plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ProfileResourceEnum } from '../enums/profile-resource.enum';

export class PatchAddressResourceDto extends OmitType(UpdateAddressDto, [
  'id',
] as const) {}

export class PatchContactResourceDto extends OmitType(UpdateContactDto, [
  'id',
] as const) {}

export class PatchBankAccountResourceDto extends OmitType(
  UpdateBankAccountDto,
  ['id'] as const,
) {}

export class PatchDocumentResourceDto extends OmitType(UpdateDocDto, [
  'id',
] as const) {}

export type PatchPartyChildResourceDto =
  | PatchAddressResourceDto
  | PatchContactResourceDto
  | PatchBankAccountResourceDto
  | PatchDocumentResourceDto;

const RESOURCE_DTO_MAP: Record<
  ProfileResourceEnum,
  ClassConstructor<PatchPartyChildResourceDto>
> = {
  [ProfileResourceEnum.ADDRESSES]: PatchAddressResourceDto,
  [ProfileResourceEnum.CONTACTS]: PatchContactResourceDto,
  [ProfileResourceEnum.BANK_ACCOUNTS]: PatchBankAccountResourceDto,
  [ProfileResourceEnum.DOCUMENTS]: PatchDocumentResourceDto,
};

export async function validatePartyChildPayload(
  resource: ProfileResourceEnum,
  payload: Record<string, unknown>,
): Promise<PatchPartyChildResourceDto> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new BadRequestException('Request body must be a JSON object.');
  }

  const dtoInstance = plainToInstance(RESOURCE_DTO_MAP[resource], payload);
  const errors = await validate(dtoInstance as object, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  if (errors.length > 0) {
    const messages = errors.flatMap((error) =>
      Object.values(error.constraints ?? {}),
    );
    throw new BadRequestException(
      messages.length > 0 ? messages : 'Validation failed.',
    );
  }

  return dtoInstance;
}
