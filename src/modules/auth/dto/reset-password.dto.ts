import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { RecieveTypeEnum, ResetTypeEnum } from '../enums/reset.enum';

export class ResetPasswordDto {
  @ApiProperty({ enum: ResetTypeEnum, example: ResetTypeEnum.OTP })
  @IsEnum(ResetTypeEnum)
  type!: ResetTypeEnum;

  @ApiProperty({ enum: RecieveTypeEnum, example: RecieveTypeEnum.EMAIL })
  @IsEnum(RecieveTypeEnum)
  medium!: RecieveTypeEnum;

  @ApiProperty({
    example: 'admin@billing.com',
    maxLength: 254,
    description: 'Email address, phone number, or WhatsApp number matching the selected medium.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  identifier!: string;
}