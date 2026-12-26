import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtAuthGuard } from '@module/auth/guards/jwt-auth.guard';
import { Party, PartySchema } from '@module/parties/schemas/party.schema';
import { UsersModule } from '@module/users/users.module';
import { User, UserSchema } from '@module/users/schemas/user.schema';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';
import {
  Organization,
  OrganizationSchema,
} from './schemas/organization.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Organization.name, schema: OrganizationSchema },
      { name: User.name, schema: UserSchema },
      { name: Party.name, schema: PartySchema },
    ]),
    UsersModule,
  ],
  controllers: [OrganizationsController],
  providers: [OrganizationsService, JwtAuthGuard],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
