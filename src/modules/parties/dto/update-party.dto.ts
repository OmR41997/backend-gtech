import { OmitType, PartialType } from '@nestjs/swagger';
import { CreatePartyDto } from './create-party.dto';

export class UpdatePartyDto extends PartialType(
  OmitType(CreatePartyDto, [
    'addresses',
    'contacts',
    'bankAccounts',
    'documents',
  ] as const),
) {}
