import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { UsersModule } from '@module/users/users.module';
import { JwtModule, type JwtSignOptions } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RevokedToken, RevokedTokenSchema } from './schemas/revoked-token.schema';
import { TokenRevocationService } from './token-revocation.service';

@Module({
  imports: [
    // Default config applies to access tokens; refresh tokens override secret/expiresIn in AuthService.
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('jwt.accessSecret'),
        signOptions: {
          algorithm: 'HS256',
          expiresIn: configService.get<string>(
            'jwt.accessExpiresIn',
            '7d',
          ) as JwtSignOptions['expiresIn'],
        },
      }),
    }),
    PassportModule.register({}),
    MongooseModule.forFeature([
      { name: RevokedToken.name, schema: RevokedTokenSchema },
    ]),
    UsersModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, TokenRevocationService, JwtStrategy, JwtAuthGuard],
  exports: [TokenRevocationService, JwtAuthGuard],
})
export class AuthModule { }
