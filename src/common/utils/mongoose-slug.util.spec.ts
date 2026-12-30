import mongoose, { Schema } from 'mongoose';
import { applySlugHook } from './mongoose-slug.util';

type HookRunner = {
  s: {
    hooks: {
      execPre: (
        name: string,
        context: unknown,
        args: unknown[],
      ) => Promise<void>;
    };
  };
};

describe('applySlugHook', () => {
  const buildModel = (modelName: string, sourceField = 'name') => {
    const schema = new Schema({
      [sourceField]: { type: String, required: true, trim: true },
      slug: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
      },
    });
    applySlugHook(schema, sourceField);
    return {
      schema,
      Model:
        mongoose.models[modelName] || mongoose.model(modelName, schema),
    };
  };

  it('generates slug from source field on validate for new documents', async () => {
    const { Model } = buildModel('SlugTestValidateNew');
    const doc = new Model({ name: 'Acme Corp Pvt. Ltd.' });
    await doc.validate();
    expect(doc.get('slug')).toBe('acme-corp-pvt-ltd');
  });

  it('overwrites manually supplied slug with slug derived from source field on validate', async () => {
    const { Model } = buildModel('SlugTestOverwrite');
    const doc = new Model({
      name: 'Trading Management Software',
      slug: 'manual-override',
    });
    await doc.validate();
    expect(doc.get('slug')).toBe('trading-management-software');
  });

  it('supports custom sourceField such as title or legalName', async () => {
    const { Model } = buildModel('SlugTestTitle', 'title');
    const doc = new Model({ title: 'Senior NestJS Developer!' });
    await doc.validate();
    expect(doc.get('slug')).toBe('senior-nestjs-developer');
  });

  it('updates slug via $set when source field changes on update queries', async () => {
    const { schema, Model } = buildModel('SlugTestUpdate');
    const query = Model.findOneAndUpdate(
      {},
      { $set: { name: 'New Client Name' }, slug: 'ignored' },
    );

    await (schema as unknown as HookRunner).s.hooks.execPre(
      'findOneAndUpdate',
      query,
      [],
    );

    const update = query.getUpdate() as Record<string, unknown>;
    expect(update.slug).toBeUndefined();
    expect(update.$set).toEqual({
      name: 'New Client Name',
      slug: 'new-client-name',
    });
  });

  it('strips manual slug override when source field is not being updated', async () => {
    const { schema, Model } = buildModel('SlugTestStrip');
    const query = Model.findOneAndUpdate(
      {},
      { $set: { slug: 'tampered-slug', other: 'value' } },
    );

    await (schema as unknown as HookRunner).s.hooks.execPre(
      'findOneAndUpdate',
      query,
      [],
    );

    const update = query.getUpdate() as Record<string, unknown>;
    expect(update.$set).toEqual({ other: 'value' });
  });

  it('generates slugs for all documents on insertMany hook', async () => {
    const { schema, Model } = buildModel('SlugTestInsertMany');
    const docs = [
      { name: 'Alpha Tech', slug: 'wrong' },
      { name: 'Beta Systems' },
    ];

    await (schema as unknown as HookRunner).s.hooks.execPre(
      'insertMany',
      Model,
      [docs],
    );

    expect(docs[0].slug).toBe('alpha-tech');
    expect(docs[1].slug).toBe('beta-systems');
  });
});
