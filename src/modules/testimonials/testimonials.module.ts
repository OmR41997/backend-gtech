import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtAuthGuard } from '@module/auth/guards/jwt-auth.guard';
import { User, UserSchema } from '@module/users/schemas/user.schema';
import { UsersModule } from '@module/users/users.module';
import {
  Testimonial,
  TestimonialSchema,
} from './schemas/testimonial.schema';
import { TestimonialsController } from './testimonials.controller';
import { TestimonialsService } from './testimonials.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Testimonial.name, schema: TestimonialSchema },
      { name: User.name, schema: UserSchema },
    ]),
    UsersModule,
  ],
  controllers: [TestimonialsController],
  providers: [TestimonialsService, JwtAuthGuard],
  exports: [TestimonialsService],
})
export class TestimonialsModule {}
