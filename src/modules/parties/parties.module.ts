import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UsersModule } from '@module/users/users.module';
import { JwtAuthGuard } from '@module/auth/guards/jwt-auth.guard';
import { User, UserSchema } from '@module/users/schemas/user.schema';
import { PartiesService } from './parties.service';
import { PartiesController } from './parties.controller';
import { Party, PartySchema } from './schemas/party.schema';
import { Address, AddressSchema } from './schemas/address.schema';
import { Contact, ContactSchema } from './schemas/contact.schema';
import { BankAccount, BankAccountSchema } from './schemas/bank-account.schema';
import { Doc, DocSchema } from './schemas/doc.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Party.name, schema: PartySchema },
      { name: Address.name, schema: AddressSchema },
      { name: Contact.name, schema: ContactSchema },
      { name: BankAccount.name, schema: BankAccountSchema },
      { name: Doc.name, schema: DocSchema },
      { name: User.name, schema: UserSchema },
    ]),
    UsersModule,
  ],
  controllers: [PartiesController],
  providers: [PartiesService, JwtAuthGuard],
  exports: [PartiesService],
})
export class PartiesModule {}
