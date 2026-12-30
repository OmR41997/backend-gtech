import { StatusEnum } from '@common/enums/status.enum';
import { applySlugHook } from '@common/utils/mongoose-slug.util';
import { BaseSchema } from '@common/schemas/base.schema';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import {
  ProductCategoryEnum,
  SoftwarePlatformEnum,
} from '../enums/product.enum';
import { Category } from './category.schema';
import {
  ProductVariant,
  ProductVariantSchema,
} from './product-variant.schema';

export type ProductDocument = HydratedDocument<Product>;

@Schema({ collection: 'products', id: false, timestamps: true })
export class Product extends BaseSchema {
  @Prop({
    type: String,
    required: true,
    enum: ProductCategoryEnum,
  })
  category!: ProductCategoryEnum;

  @Prop({ type: String, trim: true, default: null })
  subCategory?: string | null;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: Category.name,
    default: null,
  })
  categoryId?: Types.ObjectId | null;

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

  @Prop({ type: String, required: true, trim: true })
  imageUrl!: string;

  @Prop({ type: String, trim: true, default: null })
  imageAlt?: string | null;

  @Prop({ type: String, required: true, trim: true })
  summary!: string;

  @Prop({ type: [String], default: [] })
  features?: string[];

  @Prop({ type: String, trim: true, default: null })
  note?: string | null;

  @Prop({ type: Boolean, default: false })
  isFeatured!: boolean;

  @Prop({ type: Number, default: 0, min: 0 })
  order!: number;

  @Prop({ type: String, enum: StatusEnum, default: StatusEnum.ACTIVE })
  status!: StatusEnum;

  // Software-specific fields (applicable when category === 'software')
  @Prop({ type: String, trim: true, default: null })
  version?: string | null;

  @Prop({
    type: [String],
    enum: SoftwarePlatformEnum,
    default: [],
  })
  platforms?: SoftwarePlatformEnum[];

  @Prop({ type: String, trim: true, default: null })
  downloadUrl?: string | null;

  @Prop({ type: String, trim: true, default: null })
  demoUrl?: string | null;

  @Prop({ type: [String], default: [] })
  systemRequirements?: string[];

  // Hardware-specific fields (applicable when category === 'hardware')
  @Prop({ type: String, trim: true, default: null })
  brand?: string | null;

  @Prop({ type: String, trim: true, default: null })
  warranty?: string | null;

  @Prop({ type: [ProductVariantSchema], default: [] })
  variants?: ProductVariant[];
}

export const ProductSchema = SchemaFactory.createForClass(Product);
applySlugHook(ProductSchema, 'name');
ProductSchema.index({ category: 1, status: 1, order: 1, createdAt: -1 });
ProductSchema.index({ category: 1, isFeatured: 1, status: 1, order: 1 });
ProductSchema.index({ subCategory: 1, category: 1 });
ProductSchema.index({ categoryId: 1, status: 1, order: 1 });
