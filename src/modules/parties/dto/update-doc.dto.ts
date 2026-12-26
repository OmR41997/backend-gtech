import { trimCollapseSpaces } from '@common/utils/trim.util';
import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { CreateDocDto } from './create-doc.dto';

export class UpdateDocDto extends PartialType(CreateDocDto) {
  @ApiPropertyOptional({
    example: 'DOC-01HZY...',
    description:
      'Existing document ID (public DOC ID or ObjectId) to update. Omit to add a new document.',
  })
  @IsOptional()
  @Transform(trimCollapseSpaces)
  @IsString()
  @IsNotEmpty()
  id?: string;
}
