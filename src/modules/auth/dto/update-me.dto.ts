import { UpdateOrganizationInfoDto } from '@module/organizations/dto/update-organization.dto';
import { UpdateUserDto } from '@module/users/dto/update-user.dto';
import { ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsOptional, ValidateNested } from 'class-validator';

/**
 * Self-service profile update DTO for PATCH /auth/me.
 * Excludes privileged or dedicated-flow fields: role, status, password, and organization.status.
 */
export class UpdateMeDto extends OmitType(UpdateUserDto, [
  'password',
  'status',
  'role',
  'organization',
] as const) {
  @ApiPropertyOptional({
    type: UpdateOrganizationInfoDto,
    description:
      'Partial organization details. Updates the linked organization when present or creates one when missing.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateOrganizationInfoDto)
  organization?: UpdateOrganizationInfoDto;
}
