import type { Connection, Model } from 'mongoose';

export type MongoSessionTarget = Connection | Model<any> | null | undefined;
