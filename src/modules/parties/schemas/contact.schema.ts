import { BaseSchema } from '@common/schemas/base.schema';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { ContactTypeEnum } from '../enums/party.enum';

export type ContactDocument = HydratedDocument<Contact>;

@Schema({ collection: 'contacts', id: false })
export class Contact extends BaseSchema {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Party', required: true })
  partyId!: Types.ObjectId;

  @Prop({ type: String, enum: ContactTypeEnum, required: true })
  contactType!: ContactTypeEnum;

  @Prop({ type: String, required: true, trim: true })
  value!: string;

  @Prop({ type: Boolean, default: false })
  isPrimary!: boolean;
}

export const ContactSchema = SchemaFactory.createForClass(Contact);
ContactSchema.index({ contactType: 1, value: 1 }, { unique: true });
