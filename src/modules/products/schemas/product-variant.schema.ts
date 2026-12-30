import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class ProductVariant {
  @Prop({ type: String, required: true, trim: true })
  name!: string;

  @Prop({ type: String, trim: true, default: null })
  sku?: string | null;

  @Prop({ type: String, required: true, trim: true })
  imageUrl!: string;

  @Prop({ type: [String], default: [] })
  specs?: string[];
}

export const ProductVariantSchema = SchemaFactory.createForClass(ProductVariant);
