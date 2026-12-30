'use strict';

const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');

function loadEnvironmentFile() {
  const envFile = path.resolve(process.cwd(), '.env');
  if (fs.existsSync(envFile)) {
    if (typeof process.loadEnvFile !== 'function') {
      throw new Error('Loading .env requires Node.js 20.12 or newer.');
    }
    process.loadEnvFile(envFile);
  }
}

function slugify(value) {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80)
      .replace(/-+$/g, '') || 'item'
  );
}

const DEFAULT_TREE = [
  {
    name: 'Hardware',
    slug: 'hardware',
    description: 'Surveillance cameras, access control, power supplies, and IT hardware.',
    order: 0,
    children: [
      'Surveillance',
      'Power & Accessories',
      'Access Control',
      'IT Peripherals',
    ],
  },
  {
    name: 'Software',
    slug: 'software',
    description: 'Desktop, web, mobile, and cloud business management suites.',
    order: 1,
    children: [
      'Accounting & Inventory',
      'Education ERP',
      'Retail & POS',
      'Hospitality',
      'Pharmacy & Healthcare',
      'Diagnostic Lab',
      'Rental & Events',
      'Mandi & Produce Trading',
      'Dairy & Agriculture',
      'Service Operations',
      'Finance & NBFC',
      'Logistics & Warehouse',
      'Community & Nonprofit',
    ],
  },
];

function createModels() {
  const { Schema } = mongoose;

  const categorySchema = new Schema(
    {
      id: { type: String, required: true, unique: true, trim: true },
      name: { type: String, required: true, trim: true },
      slug: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
      },
      parentId: {
        type: Schema.Types.ObjectId,
        ref: 'Category',
        default: null,
      },
      description: { type: String, trim: true, default: null },
      imageUrl: { type: String, trim: true, default: null },
      order: { type: Number, default: 0, min: 0 },
      status: {
        type: String,
        enum: ['active', 'inactive'],
        default: 'active',
      },
    },
    { collection: 'categories', id: false, timestamps: true },
  );

  const productSchema = new Schema(
    {
      id: { type: String },
      category: { type: String, enum: ['hardware', 'software'] },
      subCategory: { type: String, default: null },
      categoryId: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
      slug: { type: String },
    },
    { collection: 'products', id: false, strict: false },
  );

  const Category =
    mongoose.models.Category || mongoose.model('Category', categorySchema);
  const Product =
    mongoose.models.Product || mongoose.model('Product', productSchema);

  return { Category, Product };
}

async function seedCategories() {
  loadEnvironmentFile();
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    throw new Error('MONGODB_URI must be set before running seed-categories.');
  }

  const { Category, Product } = createModels();
  await mongoose.connect(mongoUri);

  try {
    let created = 0;
    let updated = 0;
    let counter = 1;

    const rootDocs = new Map();
    const childDocs = new Map();

    // 1. Seed root categories (Software, Hardware)
    for (const rootDef of DEFAULT_TREE) {
      const id = `CAT-${String(counter).padStart(4, '0')}`;
      counter += 1;

      const result = await Category.updateOne(
        { slug: rootDef.slug },
        {
          $set: {
            name: rootDef.name,
            slug: rootDef.slug,
            parentId: null,
            description: rootDef.description,
            order: rootDef.order,
            status: 'active',
          },
          $setOnInsert: { id, imageUrl: null },
        },
        { upsert: true, runValidators: true },
      );
      if (result.upsertedCount > 0) created += 1;
      else updated += 1;

      const doc = await Category.findOne({ slug: rootDef.slug }).lean();
      rootDocs.set(rootDef.slug, doc);
    }

    // 2. Collect child names from defaults AND any existing live products in MongoDB
    const childSets = new Map([
      ['hardware', [...DEFAULT_TREE[0].children]],
      ['software', [...DEFAULT_TREE[1].children]],
    ]);

    const existingProducts = await Product.find({}).lean();
    for (const prod of existingProducts) {
      const parentSlug = String(prod.category || '').trim().toLowerCase();
      const subName =
        typeof prod.subCategory === 'string' ? prod.subCategory.trim() : '';
      if (!parentSlug || !subName || !childSets.has(parentSlug)) continue;
      const list = childSets.get(parentSlug);
      if (!list.some((item) => item.toLowerCase() === subName.toLowerCase())) {
        list.push(subName);
      }
    }

    // 3. Seed child categories linked to their parent
    for (const [parentSlug, names] of childSets.entries()) {
      const parentDoc = rootDocs.get(parentSlug);
      for (let idx = 0; idx < names.length; idx += 1) {
        const name = names[idx];
        const slug = slugify(name);
        const id = `CAT-${String(counter).padStart(4, '0')}`;
        counter += 1;

        const result = await Category.updateOne(
          { slug },
          {
            $set: {
              name,
              slug,
              parentId: parentDoc._id,
              order: idx,
              status: 'active',
            },
            $setOnInsert: { id, description: null, imageUrl: null },
          },
          { upsert: true, runValidators: true },
        );
        if (result.upsertedCount > 0) created += 1;
        else updated += 1;

        const doc = await Category.findOne({ slug }).lean();
        childDocs.set(`${parentSlug}::${slug}`, doc);
        childDocs.set(slug, doc);
      }
    }

    // 4. Backfill categoryId on existing products matching category + subCategory
    let productsLinked = 0;
    for (const prod of existingProducts) {
      const parentSlug = String(prod.category || '').trim().toLowerCase();
      const subName =
        typeof prod.subCategory === 'string' ? prod.subCategory.trim() : '';
      const targetDoc = subName
        ? childDocs.get(`${parentSlug}::${slugify(subName)}`) ||
          childDocs.get(slugify(subName))
        : rootDocs.get(parentSlug);

      if (targetDoc && String(prod.categoryId || '') !== String(targetDoc._id)) {
        await Product.updateOne(
          { _id: prod._id },
          { $set: { categoryId: targetDoc._id } },
        );
        productsLinked += 1;
      }
    }

    const total = await Category.countDocuments();
    console.info(
      `Categories seed completed: ${created} inserted, ${updated} updated (${total} total in DB), ${productsLinked} products linked.`,
    );
  } finally {
    await mongoose.disconnect();
  }
}

seedCategories().catch((error) => {
  console.error(`Categories seed failed: ${error.message}`);
  process.exitCode = 1;
});
