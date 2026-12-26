import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { RevokedTokenKindEnum } from '../enums/revoked-token.enum';

export type RevokedTokenDocument = HydratedDocument<RevokedToken>;

@Schema({ collection: 'revoked_tokens', timestamps: true })
export class RevokedToken {
  @Prop({ type: String, required: true, unique: true, trim: true })
  key!: string;

  @Prop({ type: String, required: true, enum: RevokedTokenKindEnum })
  kind!: RevokedTokenKindEnum;

  @Prop({ type: String, index: true })
  userId?: string;

  @Prop({ type: String })
  jti?: string;

  @Prop({ type: String })
  sid?: string;

  @Prop({ type: Date, required: true, default: Date.now })
  revokedAt!: Date;

  /**
   * Matches the JWT `exp` claim. MongoDB's TTL index removes the record only
   * after the token has already expired. Legacy tokens without `exp` omit this
   * field so they remain permanently revoked.
   */
  @Prop({ type: Date, default: undefined })
  expiresAt?: Date;
}

export const RevokedTokenSchema = SchemaFactory.createForClass(RevokedToken);
RevokedTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
