import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtAuthGuard } from '@module/auth/guards/jwt-auth.guard';
import { User, UserSchema } from '@module/users/schemas/user.schema';
import { UsersModule } from '@module/users/users.module';
import { CareersController } from './careers.controller';
import { CareersService } from './careers.service';
import {
  CareerApplication,
  CareerApplicationSchema,
} from './schemas/career-application.schema';
import { CareerPost, CareerPostSchema } from './schemas/career-post.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CareerPost.name, schema: CareerPostSchema },
      { name: CareerApplication.name, schema: CareerApplicationSchema },
      { name: User.name, schema: UserSchema },
    ]),
    UsersModule,
  ],
  controllers: [CareersController],
  providers: [CareersService, JwtAuthGuard],
  exports: [CareersService],
})
export class CareersModule {}
