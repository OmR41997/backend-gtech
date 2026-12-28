import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtAuthGuard } from '@module/auth/guards/jwt-auth.guard';
import { User, UserSchema } from '@module/users/schemas/user.schema';
import { UsersModule } from '@module/users/users.module';
import { InquiriesController } from './inquiries.controller';
import { InquiriesService } from './inquiries.service';
import { Inquiry, InquirySchema } from './schemas/inquiry.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Inquiry.name, schema: InquirySchema },
      { name: User.name, schema: UserSchema },
    ]),
    UsersModule,
  ],
  controllers: [InquiriesController],
  providers: [InquiriesService, JwtAuthGuard],
  exports: [InquiriesService],
})
export class InquiriesModule {}
