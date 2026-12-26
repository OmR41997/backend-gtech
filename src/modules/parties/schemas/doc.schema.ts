import { BaseSchema } from '@common/schemas/base.schema';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import {
  BusinessDocumentTypeEnum,
  DocumentVerificationStatusEnum,
} from '../enums/document.enum';

export type DocDocument = HydratedDocument<Doc>;

@Schema({ collection: 'docs', id: false })
export class Doc extends BaseSchema {
  // Party Ref
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Party', required: true })
  partyId!: Types.ObjectId;

  @Prop({
    type: String,
    enum: BusinessDocumentTypeEnum,
    required: true,
  })
  documentType!: BusinessDocumentTypeEnum;

  @Prop({ type: String, required: true, trim: true })
  documentNumber!: string;

  @Prop({ type: String, required: true })
  documentUrl!: string;

  @Prop({ type: Date })
  expiryDate?: Date;

  @Prop({
    type: String,
    enum: DocumentVerificationStatusEnum,
    default: DocumentVerificationStatusEnum.PENDING,
  })
  verificationStatus!: DocumentVerificationStatusEnum;

  @Prop({ type: String })
  rejectionReason?: string;
}

export const DocSchema = SchemaFactory.createForClass(Doc);
DocSchema.index({ documentType: 1, documentNumber: 1 }, { unique: true });
