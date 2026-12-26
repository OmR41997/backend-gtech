import { StatusEnum } from '@common/enums/status.enum';
import { trimLowercase, trimOptional } from '@common/utils/trim.util';
import { BaseFilterDto } from '@core/dto/base-filter.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { UserSortByEnum } from '../enums/user-sort.enum';

export class QueryUserDto extends BaseFilterDto {
  @ApiPropertyOptional({
    description: 'Search by name, email, organization, role, address, or contact',
    example: 'samsung',
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(150)
  search?: string;

  @ApiPropertyOptional({
    description: 'Filter by status (active, inactive)',
    enum: StatusEnum,
    example: StatusEnum.ACTIVE,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(StatusEnum)
  status?: StatusEnum;

  @ApiPropertyOptional({
    description: 'Sort field',
    enum: UserSortByEnum,
    default: UserSortByEnum.CREATED_AT,
    example: UserSortByEnum.CREATED_AT,
  })
  @IsOptional()
  @IsEnum(UserSortByEnum)
  sortBy?: UserSortByEnum = UserSortByEnum.CREATED_AT;
}
