import { StatusEnum } from '@common/enums/status.enum';
import { BaseSchema } from '@common/schemas/base.schema';
import { applySlugHook } from '@common/utils/mongoose-slug.util';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type CategoryDocument = HydratedDocument<Category>;

@Schema({ collection: 'categories', id: false, timestamps: true })
export class Category extends BaseSchema {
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

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: Category.name,
    default: null,
  })
  parentId?: Types.ObjectId | null;

  @Prop({ type: String, trim: true, default: null })
  description?: string | null;

  @Prop({ type: String, trim: true, default: null })
  imageUrl?: string | null;

  @Prop({ type: Number, default: 0, min: 0 })
  order!: number;

  @Prop({ type: String, enum: StatusEnum, default: StatusEnum.ACTIVE })
  status!: StatusEnum;
}

export const CategorySchema = SchemaFactory.createForClass(Category);
applySlugHook(CategorySchema, 'name');
CategorySchema.index({ parentId: 1, status: 1, order: 1, name: 1 });
CategorySchema.index({ status: 1, order: 1, name: 1 });
