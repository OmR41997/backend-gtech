import { StatusEnum } from '@common/enums/status.enum';
import { trimLowercase } from '@common/utils/trim.util';
import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsArray, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { OrganizationInfoDto } from './create-organization.dto';

export class UpdateOrganizationInfoDto extends PartialType(OrganizationInfoDto) {}

export class UpdateOrganizationDto extends UpdateOrganizationInfoDto {
  @ApiPropertyOptional({
    enum: StatusEnum,
    example: StatusEnum.ACTIVE,
  })
  @IsOptional()
  @Transform(trimLowercase)
  @IsEnum(StatusEnum)
  status?: StatusEnum;

  @ApiPropertyOptional({
    type: [String],
    description:
      'Optional RBAC policy/package IDs (ObjectId or public POL ID) acting as this organization permissions boundary. Admin/all scope only.',
    example: ['POL-01HZY...'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  policyIds?: string[];
}
