import { StatusEnum } from '@common/enums/status.enum';
import { BaseSchema } from '@common/schemas/base.schema';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { HeroTextAlignmentEnum } from '../enums/hero.enum';

export type HeroDocument = HydratedDocument<Hero>;

@Schema({ collection: 'heroes', id: false, timestamps: true })
export class Hero extends BaseSchema {
  @Prop({ type: String, trim: true, default: null })
  category?: string | null;

  @Prop({ type: String, required: true, trim: true })
  title!: string;

  @Prop({ type: String, required: true, trim: true })
  subtitle!: string;

  @Prop({ type: String, required: true, trim: true })
  imageUrl!: string;

  @Prop({ type: String, trim: true, default: null })
  imageAlt?: string | null;

  @Prop({ type: String, trim: true, default: null })
  ctaLabel?: string | null;

  @Prop({ type: String, trim: true, default: null })
  ctaHref?: string | null;

  @Prop({
    type: String,
    enum: HeroTextAlignmentEnum,
    default: HeroTextAlignmentEnum.LEFT,
  })
  textAlignment!: HeroTextAlignmentEnum;

  @Prop({ type: Number, default: 0, min: 0 })
  order!: number;

  @Prop({ type: String, enum: StatusEnum, default: StatusEnum.ACTIVE })
  status!: StatusEnum;
}

export const HeroSchema = SchemaFactory.createForClass(Hero);
HeroSchema.index({ status: 1, order: 1, createdAt: -1 });
