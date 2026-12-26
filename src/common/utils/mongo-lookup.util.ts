import { NotFoundException } from '@nestjs/common';
import { ClientSession, Model, Types } from 'mongoose';

export async function findByIdOrPublicId<T extends object>(
  model: Model<T>,
  id: string,
  label: string,
  session?: ClientSession,
) {
  const options = session ? { session } : undefined;
  const doc = Types.ObjectId.isValid(id)
    ? await model.findById(id, null, options).exec()
    : await model.findOne({ id }, null, options).exec();

  if (!doc) {
    throw new NotFoundException(`${label} with ID ${id} not found`);
  }

  return doc;
}

export async function findScopedByIdOrPublicId<T extends object>(
  model: Model<T>,
  id: string,
  scopeFilter: Record<string, unknown>,
  label: string,
  session?: ClientSession,
  notFoundMessage?: string,
) {
  const trimmed = id.trim();
  const filter = Types.ObjectId.isValid(trimmed)
    ? { _id: new Types.ObjectId(trimmed), ...scopeFilter }
    : { id: trimmed, ...scopeFilter };
  const doc = await model
    .findOne(filter, null, session ? { session } : undefined)
    .exec();

  if (!doc) {
    throw new NotFoundException(
      notFoundMessage ?? `${label} with ID ${id} not found`,
    );
  }

  return doc;
}
