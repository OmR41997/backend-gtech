import { StatusEnum } from '@common/enums/status.enum';
import { BaseSchema } from '@common/schemas/base.schema';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type UserDocument = HydratedDocument<User>;

@Schema({ collection: 'users', id: false, timestamps: true })
export class User extends BaseSchema {
  @Prop({ required: true, unique: true })
  email!: string;

  @Prop({ required: true })
  password!: string;

  @Prop({ type: String, default: StatusEnum.INACTIVE, enum: StatusEnum })
  status!: StatusEnum;

  // Role Ref
  @Prop({
    type: [MongooseSchema.Types.ObjectId],
    ref: 'Role',
    default: undefined,
  })
  roleId?: Types.ObjectId[];

  // Party Ref
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Party' })
  partyId?: Types.ObjectId;

  @Prop()
  lastLoginAt?: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);
