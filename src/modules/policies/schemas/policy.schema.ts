import { StatusEnum } from '@common/enums/status.enum';
import { applySlugHook } from '@common/utils/mongoose-slug.util';
import { BaseSchema } from '@common/schemas/base.schema';
import { PermissionMatrix } from '@module/roles/interfaces/role-permission.interface';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export type PolicyDocument = HydratedDocument<Policy>;

@Schema({ collection: 'policies', id: false, timestamps: true })
export class Policy extends BaseSchema {
  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, required: true, trim: true, lowercase: true })
  slug!: string;

  @Prop({ type: String })
  description?: string;

  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] })
  permissions!: PermissionMatrix[];

  @Prop({ type: String, enum: StatusEnum, default: StatusEnum.INACTIVE })
  status!: StatusEnum;
}

export const PolicySchema = SchemaFactory.createForClass(Policy);
applySlugHook(PolicySchema, 'name');
PolicySchema.index({ slug: 1, createdBy: 1 }, { unique: true });
PolicySchema.index({ createdBy: 1, status: 1 });
