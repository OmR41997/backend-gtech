import { BaseSchema } from '@common/schemas/base.schema';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AddressTypeEnum } from '../enums/party.enum';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type AddressDocument = HydratedDocument<Address>;

@Schema({ collection: 'addresses', id: false })
export class Address extends BaseSchema {
  // Party Ref
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Party', required: true })
  partyId!: Types.ObjectId;

  @Prop({ type: String, enum: AddressTypeEnum, required: true })
  addressType!: AddressTypeEnum;

  @Prop({ type: String, required: true })
  addressLine1!: string;

  @Prop({ type: String })
  addressLine2?: string;

  @Prop({ type: String })
  landmark?: string;

  @Prop({ type: String, required: true })
  city!: string;

  @Prop({ type: String, required: true })
  state!: string;

  @Prop({ type: String, required: true })
  country!: string;

  @Prop({ type: String, required: true })
  postalCode!: string;

  @Prop({ type: Number, min: -90, max: 90 })
  latitude?: number;

  @Prop({ type: Number, min: -180, max: 180 })
  longitude?: number;

  @Prop({ type: Boolean, default: false })
  isPrimary!: boolean;
}

export const AddressSchema = SchemaFactory.createForClass(Address);
AddressSchema.index(
  { partyId: 1, latitude: 1, longitude: 1 },
  {
    unique: true,
    partialFilterExpression: {
      latitude: { $type: 'number' },
      longitude: { $type: 'number' },
    },
  },
);
