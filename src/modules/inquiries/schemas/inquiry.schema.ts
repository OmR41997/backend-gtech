import { BaseSchema } from '@common/schemas/base.schema';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { InquiryStatusEnum } from '../enums/inquiry.enum';

export type InquiryDocument = HydratedDocument<Inquiry>;

@Schema({ collection: 'inquiries', id: false, timestamps: true })
export class Inquiry extends BaseSchema {
  @Prop({ type: String, required: true, trim: true })
  name!: string;

  @Prop({ type: String, trim: true, lowercase: true, default: null })
  email?: string | null;

  @Prop({ type: String, trim: true, default: null })
  phone?: string | null;

  @Prop({ type: String, required: true, trim: true })
  message!: string;

  @Prop({ type: String, required: true, trim: true })
  address!: string;

  @Prop({
    type: String,
    enum: InquiryStatusEnum,
    default: InquiryStatusEnum.PENDING,
  })
  status!: InquiryStatusEnum;
}

export const InquirySchema = SchemaFactory.createForClass(Inquiry);
InquirySchema.index({ status: 1, createdAt: -1 });
