import { trimLowercase, trimOptional } from '@common/utils/trim.util';
import { BaseFilterDto } from '@core/dto/base-filter.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PartySortByEnum } from '../enums/party-sort.enum';
import { PartyTypeEnum } from '../enums/party.enum';

export class QueryPartyDto extends BaseFilterDto {
  @ApiPropertyOptional({
    description: 'Search by display name or legal name',
    example: 'Acme',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(150)
  search?: string;

  @ApiPropertyOptional({
    description: 'Filter by party type',
    enum: PartyTypeEnum,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(PartyTypeEnum)
  partyType?: PartyTypeEnum;

  @ApiPropertyOptional({
    description: 'Sort field',
    enum: PartySortByEnum,
    default: PartySortByEnum.CREATED_AT,
  })
  @IsOptional()
  @IsEnum(PartySortByEnum)
  sortBy?: PartySortByEnum = PartySortByEnum.CREATED_AT;
}
