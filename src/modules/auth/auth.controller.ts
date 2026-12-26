import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiBody,
  ApiExtraModels,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { AuthService } from './auth.service';
import { ApiStandardResponses } from '@core/decorators/api-standard-responses.decorator';
import { AuthenticatedOnly } from '@core/decorators/access-authorization.decorator';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { LogoutDto } from './dto/logout.dto';
import type { AuthenticatedRequest } from '@common/interfaces/authenticated.interface';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import {
  PatchAddressResourceDto,
  PatchBankAccountResourceDto,
  PatchContactResourceDto,
  PatchDocumentResourceDto,
} from './dto/profile-resource.dto';
import { ResetVerificationDto } from './dto/reset-verification.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { ProfileResourceEnum } from './enums/profile-resource.enum';
import { UseThrottleProfile } from '@core/decorators/throttle.decorator';
import { AUTH_COOKIE_NAMES } from './constants/auth.constant';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
  ) { }

  @Post("register")
  @ApiOperation({ summary: 'To create a new user' })
  @ApiResponse({
    status: 201,
    description: 'The user has been successfully created.',
  })
  @ApiStandardResponses()
  async register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'To login a user' })
  @ApiResponse({
    status: 200,
    description: 'The user has been successfully logged in.',
  })
  async login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'To refresh an access token' })
  @ApiResponse({
    status: 200,
    description: 'Token has been successfully refreshed.',
  })
  @ApiStandardResponses()
  async refresh(@Body() refreshTokenDto: RefreshTokenDto) {
    return this.authService.refresh(refreshTokenDto.refreshToken);
  }

  @Post('change-password')
  @UseThrottleProfile('auth')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'To login a user' })
  @ApiResponse({
    status: 200,
    description: 'The user has been successfully logged in.',
  })
  async changePassword(@Req() request: AuthenticatedRequest, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(request.user.id, dto);
  }

  @Post('forgot-password')
  @UseThrottleProfile('otpResend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'To reset a password' })
  @ApiResponse({
    status: 200,
    description: 'Password reset link/otp has been sent to the user.',
  })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post('reset-verification')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'To verify token or otp' })
  @ApiResponse({
    status: 200,
    description: 'Password reset link/otp has been successfully verified.',
  })
  async resetVerification(@Body() dto: ResetVerificationDto) {
    return this.authService.resetVerification(dto);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @AuthenticatedOnly()
  @ApiOperation({ summary: 'To logout the current user' })
  @ApiResponse({
    status: 200,
    description: 'User has been successfully logged out and tokens revoked.',
  })
  @ApiStandardResponses()
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
    @Body() logoutDto?: LogoutDto,
  ) {
    const accessToken = this.extractBearerToken(request);
    const result = await this.authService.logout({
      accessToken,
      user: request.user,
      refreshToken: logoutDto?.refreshToken,
      redirectUrl: logoutDto?.redirectUrl,
    });

    response.setHeader('Clear-Site-Data', '"cache", "cookies", "storage"');
    response.setHeader(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, proxy-revalidate',
    );
    response.setHeader('Pragma', 'no-cache');
    response.setHeader('Expires', '0');

    for (const cookieName of AUTH_COOKIE_NAMES) {
      response.clearCookie(cookieName, { path: '/' });
    }

    return result;
  }


  @Get('me')
  @AuthenticatedOnly()
  @ApiOperation({ summary: 'To get the current user' })
  @ApiResponse({
    status: 200,
    description: 'The user has been successfully retrieved.',
  })
  @ApiStandardResponses()
  async me(@Req() request: AuthenticatedRequest) {
    return this.authService.getCurrentUser({
      userId: request.user.id,
      ...(request.user.activeRoleId ? { roleId: request.user.activeRoleId } : {})
    });
  }

  @Patch('me')
  @AuthenticatedOnly()
  @ApiOperation({
    summary:
      'Update the current user profile, party, organization, addresses, contacts, bank accounts, and documents',
  })
  @ApiResponse({
    status: 200,
    description: 'The current user has been successfully updated.',
  })
  @ApiStandardResponses()
  async updateMe(
    @Req() request: AuthenticatedRequest,
    @Body() updateMeDto: UpdateMeDto,
  ) {
    return this.authService.updateCurrentUser(
      {
        userId: request.user.id,
        ...(request.user.activeRoleId
          ? { roleId: request.user.activeRoleId }
          : {}),
      },
      updateMeDto,
    );
  }

  @Patch('me/:resource/:id')
  @AuthenticatedOnly()
  @ApiExtraModels(
    PatchAddressResourceDto,
    PatchContactResourceDto,
    PatchBankAccountResourceDto,
    PatchDocumentResourceDto,
  )
  @ApiOperation({
    summary:
      'Update an existing address, contact, bank account, or document on the current user profile',
  })
  @ApiParam({
    name: 'resource',
    enum: ProfileResourceEnum,
    description: 'Profile resource type to update.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Record MongoDB _id or public ID (ADR-/CNT-/BNK-/DOC-).',
  })
  @ApiBody({
    schema: {
      oneOf: [
        { $ref: getSchemaPath(PatchAddressResourceDto) },
        { $ref: getSchemaPath(PatchContactResourceDto) },
        { $ref: getSchemaPath(PatchBankAccountResourceDto) },
        { $ref: getSchemaPath(PatchDocumentResourceDto) },
      ],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'The profile resource has been successfully updated.',
  })
  @ApiStandardResponses()
  async updateMeResource(
    @Req() request: AuthenticatedRequest,
    @Param('resource', new ParseEnumPipe(ProfileResourceEnum))
    resource: ProfileResourceEnum,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.authService.updateCurrentUserResource(
      {
        userId: request.user.id,
        ...(request.user.activeRoleId
          ? { roleId: request.user.activeRoleId }
          : {}),
      },
      resource,
      id,
      body,
    );
  }

  @Delete('me/:resource/:id')
  @AuthenticatedOnly()
  @ApiOperation({
    summary:
      'Remove an existing address, contact, bank account, or document from the current user profile',
  })
  @ApiParam({
    name: 'resource',
    enum: ProfileResourceEnum,
    description: 'Profile resource type to remove.',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Record MongoDB _id or public ID (ADR-/CNT-/BNK-/DOC-).',
  })
  @ApiResponse({
    status: 200,
    description: 'The profile resource has been successfully removed.',
  })
  @ApiStandardResponses()
  async removeMeResource(
    @Req() request: AuthenticatedRequest,
    @Param('resource', new ParseEnumPipe(ProfileResourceEnum))
    resource: ProfileResourceEnum,
    @Param('id') id: string,
  ) {
    return this.authService.removeCurrentUserResource(
      {
        userId: request.user.id,
        ...(request.user.activeRoleId
          ? { roleId: request.user.activeRoleId }
          : {}),
      },
      resource,
      id,
    );
  }

  private extractBearerToken(request: AuthenticatedRequest): string {
    const authorization = request.headers.authorization?.trim();
    const match = authorization ? /^Bearer\s+(\S+)$/i.exec(authorization) : null;
    if (!match?.[1]) {
      throw new UnauthorizedException({
        code: 'ACCESS_TOKEN_REQUIRED',
        message: 'A bearer access token is required',
      });
    }
    return match[1];
  }
}
