import { StatusEnum } from '@common/enums/status.enum';
import { applySlugHook } from '@common/utils/mongoose-slug.util';
import { BaseSchema } from '@common/schemas/base.schema';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ClientDocument = HydratedDocument<Client>;

@Schema({ collection: 'clients', id: false, timestamps: true })
export class Client extends BaseSchema {
  @Prop({ type: String, required: true, trim: true })
  name!: string;

  @Prop({
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
  })
  slug!: string;

  @Prop({ type: String, trim: true, default: null })
  logo?: string | null;

  @Prop({ type: String, trim: true, default: null })
  website?: string | null;

  @Prop({ type: String, trim: true, default: null })
  industry?: string | null;

  @Prop({ type: String, trim: true, default: null })
  description?: string | null;

  @Prop({ type: String, trim: true, default: null })
  contactPerson?: string | null;

  @Prop({ type: String, trim: true, lowercase: true, default: null })
  email?: string | null;

  @Prop({ type: String, trim: true, default: null })
  phone?: string | null;

  @Prop({ type: String, trim: true, default: null })
  country?: string | null;

  @Prop({ type: String, enum: StatusEnum, default: StatusEnum.ACTIVE })
  status!: StatusEnum;
}

export const ClientSchema = SchemaFactory.createForClass(Client);
applySlugHook(ClientSchema, 'name');
ClientSchema.index({ status: 1, industry: 1, createdAt: -1 });
ClientSchema.index({ status: 1, country: 1, createdAt: -1 });
ClientSchema.index({ status: 1, name: 1 });
