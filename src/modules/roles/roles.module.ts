import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtAuthGuard } from '@module/auth/guards/jwt-auth.guard';
import {
  Organization,
  OrganizationSchema,
} from '@module/organizations/schemas/organization.schema';
import { Party, PartySchema } from '@module/parties/schemas/party.schema';
import { Policy, PolicySchema } from '@module/policies/schemas/policy.schema';
import { UsersModule } from '@module/users/users.module';
import { User, UserSchema } from '@module/users/schemas/user.schema';
import { RolesController } from './roles.controller';
import { RolesService } from './roles.service';
import { Role, RoleSchema } from './schemas/role.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Role.name, schema: RoleSchema },
      { name: User.name, schema: UserSchema },
      { name: Organization.name, schema: OrganizationSchema },
      { name: Party.name, schema: PartySchema },
      { name: Policy.name, schema: PolicySchema },
    ]),
    UsersModule,
  ],
  controllers: [RolesController],
  providers: [RolesService, JwtAuthGuard],
  exports: [RolesService],
})
export class RolesModule {}
