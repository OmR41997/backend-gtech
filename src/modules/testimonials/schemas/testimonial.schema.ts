import { BaseSchema } from '@common/schemas/base.schema';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type TestimonialDocument = HydratedDocument<Testimonial>;

@Schema({ collection: 'testimonials', id: false, timestamps: true })
export class Testimonial extends BaseSchema {
  @Prop({ type: String, required: true, trim: true })
  name!: string;

  @Prop({ type: String, trim: true, default: null })
  company?: string | null;

  @Prop({ type: String, required: true, trim: true })
  message!: string;

  @Prop({ type: String, trim: true, default: null })
  imageUrl?: string | null;

  @Prop({ type: Number, min: 1, max: 5, default: null })
  rating?: number | null;
}

export const TestimonialSchema = SchemaFactory.createForClass(Testimonial);
TestimonialSchema.index({ rating: -1, createdAt: -1 });
