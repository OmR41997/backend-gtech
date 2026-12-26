import { BaseSchema } from '@common/schemas/base.schema';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import {
  BankAccountTypeEnum,
  BankVerificationStatusEnum,
} from '../enums/bank.enum';

export type BankAccountDocument = HydratedDocument<BankAccount>;

@Schema({ collection: 'bankaccounts', id: false })
export class BankAccount extends BaseSchema {
  // Party Ref
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Party', required: true })
  partyId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  accountHolderName!: string;

  @Prop({ type: String, required: true })
  bankName!: string;

  @Prop({ type: String, required: true })
  accountNumberEncrypted!: string;

  @Prop({ type: String, required: true })
  accountNumberLast4!: string;

  @Prop({ type: String, required: true })
  ifscCode!: string;

  @Prop({ type: String, required: true })
  branchName!: string;

  @Prop({
    type: String,
    enum: BankAccountTypeEnum,
    default: BankAccountTypeEnum.CURRENT,
  })
  accountType!: BankAccountTypeEnum;

  @Prop({
    type: String,
    enum: BankVerificationStatusEnum,
    default: BankVerificationStatusEnum.PENDING,
  })
  verificationStatus!: BankVerificationStatusEnum;

  @Prop({ type: Boolean, default: false })
  isPrimary!: boolean;
}

export const BankAccountSchema = SchemaFactory.createForClass(BankAccount);
BankAccountSchema.index({ accountNumberLast4: 1 });
