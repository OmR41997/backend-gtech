import { applySlugHook } from '@common/utils/mongoose-slug.util';
import { BaseSchema } from '@common/schemas/base.schema';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { PartyTypeEnum } from '../enums/party.enum';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type PartyDocument = HydratedDocument<Party>;

@Schema({ collection: 'parties', id: false })
export class Party extends BaseSchema {
  @Prop({
    type: String,
    enum: PartyTypeEnum,
    required: true,
  })
  partyType!: PartyTypeEnum;

  @Prop({ type: String, required: true })
  displayName!: string;

  @Prop({ type: String, required: true })
  legalName!: string;

  @Prop({ type: String, required: true, trim: true, lowercase: true })
  slug!: string;

  @Prop({ type: String })
  imageUrl?: string;

  // User Ref
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  // Organization Ref
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Organization' })
  organizationId?: Types.ObjectId;
}

export const PartySchema = SchemaFactory.createForClass(Party);
applySlugHook(PartySchema, 'legalName');
PartySchema.index({ slug: 1, userId: 1 }, { unique: true });
