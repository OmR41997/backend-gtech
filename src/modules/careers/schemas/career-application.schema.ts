import { BaseSchema } from '@common/schemas/base.schema';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { CareerApplicationStatusEnum } from '../enums/career.enum';

export type CareerApplicationDocument = HydratedDocument<CareerApplication>;

@Schema({ collection: 'career_applications', id: false, timestamps: true })
export class CareerApplication extends BaseSchema {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'CareerPost',
    required: true,
  })
  careerPostId!: Types.ObjectId;

  // Basic Information
  @Prop({ type: String, required: true, trim: true })
  name!: string;

  @Prop({ type: String, required: true, lowercase: true, trim: true })
  email!: string;

  @Prop({ type: String, required: true, trim: true })
  mobile!: string;

  // Additional Information
  @Prop({ type: Number, min: 0, default: null })
  experience?: number | null;

  @Prop({ type: String, trim: true, default: null })
  currentCompany?: string | null;

  @Prop({ type: String, trim: true, default: null })
  currentDesignation?: string | null;

  @Prop({ type: String, trim: true, default: null })
  expectedSalary?: string | null;

  @Prop({ type: String, trim: true, default: null })
  noticePeriod?: string | null;

  @Prop({ type: String, required: true, trim: true })
  resumeUrl!: string;

  @Prop({ type: String, trim: true, default: null })
  coverLetter?: string | null;

  // Internal HR Management
  @Prop({
    type: String,
    enum: CareerApplicationStatusEnum,
    default: CareerApplicationStatusEnum.PENDING,
  })
  status!: CareerApplicationStatusEnum;
}

export const CareerApplicationSchema =
  SchemaFactory.createForClass(CareerApplication);
CareerApplicationSchema.index({ careerPostId: 1, email: 1 });
CareerApplicationSchema.index({ status: 1, createdAt: -1 });
