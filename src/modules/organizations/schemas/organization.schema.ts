import { applySlugHook } from '@common/utils/mongoose-slug.util';
import { BaseSchema } from '@common/schemas/base.schema';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, Schema as MongooseSchema } from 'mongoose';
import { OrganizationTypeEnum } from '../enums/organization-type.enum';
import { StatusEnum } from '@common/enums/status.enum';

export type OrganizationDocument = HydratedDocument<Organization>;

@Schema({ collection: 'organizations', id: false })
export class Organization extends BaseSchema {
  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, required: true, unique: true, trim: true, lowercase: true })
  slug!: string;

  @Prop({ type: String, required: true, unique: true })
  code!: string;

  @Prop({
    type: String,
    enum: OrganizationTypeEnum,
    required: true,
  })
  type!: OrganizationTypeEnum;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({
    type: [MongooseSchema.Types.ObjectId],
    ref: 'Policy',
    default: undefined,
  })
  policyIds?: Types.ObjectId[];

  @Prop({ type: String, enum: StatusEnum, default: StatusEnum.INACTIVE })
  status!: StatusEnum;
}

export const OrganizationSchema = SchemaFactory.createForClass(Organization);
applySlugHook(OrganizationSchema, 'name');
