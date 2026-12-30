import { applySlugHook } from '@common/utils/mongoose-slug.util';
import { BaseSchema } from '@common/schemas/base.schema';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { CareerStatusEnum, EmploymentTypeEnum } from '../enums/career.enum';
import { Salary, SalarySchema } from './salary.schema';

export type CareerPostDocument = HydratedDocument<CareerPost>;

@Schema({ collection: 'careers', id: false, timestamps: true })
export class CareerPost extends BaseSchema {
  @Prop({ type: String, required: true, trim: true })
  title!: string;

  @Prop({
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
  })
  slug!: string;

  @Prop({ type: String, enum: EmploymentTypeEnum, default: null })
  employmentType?: EmploymentTypeEnum | null;

  @Prop({ type: String, required: true, trim: true })
  experience!: string;

  @Prop({ type: String, required: true, trim: true })
  qualification!: string;

  @Prop({ type: String, trim: true, default: null })
  location?: string | null;

  @Prop({ type: SalarySchema, default: null })
  salary?: Salary | null;

  @Prop({ type: String, trim: true, default: null })
  description?: string | null;

  @Prop({ type: [String], default: [] })
  requirements?: string[];

  @Prop({ type: [String], default: [] })
  responsibilities?: string[];

  @Prop({ type: Date, default: null })
  lastDate?: Date | null;

  @Prop({
    type: String,
    enum: CareerStatusEnum,
    default: CareerStatusEnum.DRAFT,
  })
  status!: CareerStatusEnum;
}

export const CareerPostSchema = SchemaFactory.createForClass(CareerPost);
applySlugHook(CareerPostSchema, 'title');
CareerPostSchema.index({ status: 1, createdAt: -1 });
