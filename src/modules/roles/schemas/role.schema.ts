import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { PermissionMatrix } from '../interfaces/role-permission.interface';
import { StatusEnum } from '@common/enums/status.enum';
import { applySlugHook } from '@common/utils/mongoose-slug.util';
import { BaseSchema } from '@common/schemas/base.schema';
import { RoleCodeEnum } from '../enums/role.enum';

export type RoleDocument = HydratedDocument<Role>;

@Schema({ collection: 'roles', id: false, timestamps: true })
export class Role extends BaseSchema {
  @Prop({ type: String, enum: RoleCodeEnum, required: true })
  rolecode!: string;

  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: String, required: true, trim: true, lowercase: true })
  slug!: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  userId?: Types.ObjectId;

  @Prop({
    type: [MongooseSchema.Types.ObjectId],
    ref: 'Policy',
    default: undefined,
  })
  policyIds?: Types.ObjectId[];

  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] })
  permissionMatrix!: PermissionMatrix[];

  @Prop({ type: String, enum: StatusEnum, default: StatusEnum.INACTIVE })
  status!: StatusEnum;
}

export const RoleSchema = SchemaFactory.createForClass(Role);
applySlugHook(RoleSchema, 'name');
RoleSchema.index({ slug: 1, createdBy: 1 }, { unique: true });
RoleSchema.index({ rolecode: 1, createdBy: 1 });
