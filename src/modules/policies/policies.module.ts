import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtAuthGuard } from '@module/auth/guards/jwt-auth.guard';
import {
  Organization,
  OrganizationSchema,
} from '@module/organizations/schemas/organization.schema';
import { Party, PartySchema } from '@module/parties/schemas/party.schema';
import { Role, RoleSchema } from '@module/roles/schemas/role.schema';
import { User, UserSchema } from '@module/users/schemas/user.schema';
import { UsersModule } from '@module/users/users.module';
import { PoliciesController } from './policies.controller';
import { PoliciesService } from './policies.service';
import { Policy, PolicySchema } from './schemas/policy.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Policy.name, schema: PolicySchema },
      { name: Role.name, schema: RoleSchema },
      { name: Organization.name, schema: OrganizationSchema },
      { name: Party.name, schema: PartySchema },
      { name: User.name, schema: UserSchema },
    ]),
    UsersModule,
  ],
  controllers: [PoliciesController],
  providers: [PoliciesService, JwtAuthGuard],
  exports: [PoliciesService],
})
export class PoliciesModule {}
