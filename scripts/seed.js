'use strict';

const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const ADMIN_ROLE = {
  id: 'ROLE_0001',
  code: 'super-admin',
  slug: 'super-admin',
  name: 'Super Admin',
};
// Keep these names aligned with the module keys used by @AccessAuthorization.
const PERMISSIONS = [
  'users',
  'roles',
  'policies',
  'parties',
  'organizations',
  'heroes',
  'products',
  'clients',
  'careers',
  'inquiries',
  'testimonials',
].map((module) => ({
    module,
    actions: ['create', 'read', 'update', 'delete', 'export'],
    scope: 'all',
  }),
);

function loadEnvironmentFile() {
  const envFile = path.resolve(process.cwd(), '.env');
  if (fs.existsSync(envFile)) {
    if (typeof process.loadEnvFile !== 'function') {
      throw new Error('Loading .env requires Node.js 20.12 or newer.');
    }
    process.loadEnvFile(envFile);
  }
}

function getAdminCredentials() {
  const mongoUri = process.env.MONGODB_URI?.trim();
  const email = process.env.DEFAULT_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.DEFAULT_ADMIN_PASSWORD;

  if (!mongoUri) {
    throw new Error('MONGODB_URI must be set before running the seed.');
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('DEFAULT_ADMIN_EMAIL must be a valid email address.');
  }
  if (!password || password.length < 12) {
    throw new Error(
      'DEFAULT_ADMIN_PASSWORD must contain at least 12 characters.',
    );
  }

  return { mongoUri, email, password };
}

function getBcryptSaltRounds() {
  const raw = process.env.BCRYPT_SALT_ROUNDS?.trim();
  if (!raw) {
    return 10;
  }
  if (!/^\d+$/.test(raw)) {
    throw new Error('BCRYPT_SALT_ROUNDS must be an integer between 4 and 31.');
  }
  const saltRounds = Number(raw);
  if (!Number.isSafeInteger(saltRounds) || saltRounds < 4 || saltRounds > 31) {
    throw new Error('BCRYPT_SALT_ROUNDS must be an integer between 4 and 31.');
  }
  return saltRounds;
}

function hashPassword(password, saltRounds) {
  return bcrypt.hashSync(password, saltRounds);
}

function createModels() {
  const { Schema } = mongoose;
  const objectId = Schema.Types.ObjectId;
  const userSchema = new Schema(
    {
      id: { type: String, required: true, unique: true, trim: true },
      email: { type: String, required: true, unique: true, trim: true },
      password: { type: String, required: true },
      status: {
        type: String,
        enum: ['active', 'inactive'],
        default: 'inactive',
      },
      roleId: [{ type: objectId, ref: 'Role' }],
      partyId: { type: objectId, ref: 'Party' },
    },
    { collection: 'users', id: false, timestamps: true },
  );
  const roleSchema = new Schema(
    {
      id: { type: String, required: true, unique: true, trim: true },
      rolecode: { type: String, required: true },
      name: { type: String, required: true },
      slug: { type: String, required: true, trim: true, lowercase: true },
      userId: { type: objectId, ref: 'User' },
      createdBy: { type: objectId, ref: 'User' },
      permissionMatrix: {
        type: [
          new Schema(
            {
              module: { type: String, required: true },
              actions: { type: [String], required: true },
              scope: { type: String, required: true },
            },
            { _id: false },
          ),
        ],
        default: [],
      },
      status: {
        type: String,
        enum: ['active', 'inactive'],
        default: 'inactive',
      },
    },
    { collection: 'roles', id: false, timestamps: true },
  );
  roleSchema.index({ slug: 1, createdBy: 1 }, { unique: true });

  return {
    User: mongoose.models.User || mongoose.model('User', userSchema),
    Role: mongoose.models.Role || mongoose.model('Role', roleSchema),
  };
}

async function seedSuperAdmin() {
  loadEnvironmentFile();
  const { mongoUri, email, password } = getAdminCredentials();
  const saltRounds = getBcryptSaltRounds();
  const { User, Role } = createModels();

  await mongoose.connect(mongoUri);
  try {
    const user = await User.findOneAndUpdate(
      { email },
      {
        $set: { status: 'active' },
        $setOnInsert: {
          id: 'USER_0001',
          email,
          password: hashPassword(password, saltRounds),
        },
      },
      { returnDocument: 'after', upsert: true, runValidators: true },
    );

    if (!user) {
      throw new Error('Could not create or retrieve the super-admin user.');
    }

    const role = await Role.findOneAndUpdate(
      { rolecode: ADMIN_ROLE.code },
      {
        $set: {
          name: ADMIN_ROLE.name,
          slug: ADMIN_ROLE.slug,
          rolecode: ADMIN_ROLE.code,
          userId: user._id,
          permissionMatrix: PERMISSIONS,
          status: 'active',
        },
        $setOnInsert: { id: ADMIN_ROLE.id },
      },
      { returnDocument: 'after', upsert: true, runValidators: true },
    );

    if (!role) {
      throw new Error('Could not create or retrieve the super-admin role.');
    }

    await User.updateOne(
      { _id: user._id },
      { $addToSet: { roleId: role._id } },
      { runValidators: true },
    );

    console.info(`Super-admin seed completed for ${email}.`);
    console.info('Existing account passwords are not changed by this seed.');
  } finally {
    await mongoose.disconnect();
  }
}

seedSuperAdmin().catch((error) => {
  console.error(`Super-admin seed failed: ${error.message}`);
  process.exitCode = 1;
});
