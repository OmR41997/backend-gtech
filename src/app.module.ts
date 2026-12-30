import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './core/config/environment.config';
import { GlobalExceptionFilter } from '@core/filters/global-exception.filter';
import { ThrottleGuard } from '@core/guards/throttle.guard';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { TransformInterceptor } from '@core/interceptors/transform.interceptor';
import { CacheModule } from '@infrastructure/cache/cache.module';
import { DatabaseModule } from '@infrastructure/database/database.module';
import { UsersModule } from '@module/users/users.module';
import { AuthModule } from '@module/auth/auth.module';
import { RolesModule } from '@module/roles/roles.module';
import { PartiesModule } from '@module/parties/parties.module';
import { PoliciesModule } from '@module/policies/policies.module';
import { OrganizationsModule } from '@module/organizations/organizations.module';
import { InquiriesModule } from './modules/inquiries/inquiries.module';
import { TestimonialsModule } from './modules/testimonials/testimonials.module';
import { CareersModule } from './modules/careers/careers.module';
import { HeroesModule } from './modules/heroes/heroes.module';
import { ProductsModule } from './modules/products/products.module';
import { ClientsModule } from './modules/clients/clients.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [() => validateEnvironment(process.env)],
    }),
    CacheModule,
    DatabaseModule,
    UsersModule,
    AuthModule,
    RolesModule,
    PartiesModule,
    PoliciesModule,
    OrganizationsModule,
    InquiriesModule,
    TestimonialsModule,
    CareersModule,
    HeroesModule,
    ProductsModule,
    ClientsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottleGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TransformInterceptor,
    }
  ],
})
export class AppModule { }
