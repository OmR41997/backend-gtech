import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Organization, OrganizationSchema } from '../organizations/schemas/organization.schema';
import { Address, AddressSchema } from '../parties/schemas/address.schema';
import { BankAccount, BankAccountSchema } from '../parties/schemas/bank-account.schema';
import { Contact, ContactSchema } from '../parties/schemas/contact.schema';
import { Doc, DocSchema } from '../parties/schemas/doc.schema';
import { Party, PartySchema } from '../parties/schemas/party.schema';
import { Policy, PolicySchema } from '../policies/schemas/policy.schema';
import { Role, RoleSchema } from '../roles/schemas/role.schema';
import { PermissionService } from '../roles/permission/permission.service';
import { AccessAuthorizationGuard } from '../../core/guards/access-authorization.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { User, UserSchema } from './schemas/user.schema';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Role.name, schema: RoleSchema },
      { name: Party.name, schema: PartySchema },
      { name: Policy.name, schema: PolicySchema },
      { name: Organization.name, schema: OrganizationSchema },
      { name: Address.name, schema: AddressSchema },
      { name: Contact.name, schema: ContactSchema },
      { name: BankAccount.name, schema: BankAccountSchema },
      { name: Doc.name, schema: DocSchema },
    ]),
  ],
  controllers: [UsersController],
  providers: [UsersService, PermissionService, AccessAuthorizationGuard, JwtAuthGuard],
  // AuthModule uses the authorization decorator on its own controller, so it
  // needs the guard and its permission provider from this module as well.
  exports: [UsersService, PermissionService, AccessAuthorizationGuard],
})
export class UsersModule {}
