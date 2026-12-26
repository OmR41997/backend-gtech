import { trimOptional } from '@common/utils/trim.util';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class LogoutDto {
  @ApiPropertyOptional({
    description:
      'Optional refresh token to revoke along with the current access token.',
    maxLength: 4096,
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  refreshToken?: string;

  @ApiPropertyOptional({
    description:
      'Optional redirect URL returned after logout. Defaults to empty string or a user-condition fallback URL when omitted.',
    default: '',
    maxLength: 2048,
  })
  @IsOptional()
  @Transform(trimOptional)
  @IsString()
  @MaxLength(2048)
  redirectUrl?: string;
}
