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

function getMongoUri() {
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    throw new Error('MONGODB_URI must be set before running db-clean.');
  }
  return mongoUri;
}

async function cleanDatabase() {
  loadEnvironmentFile();
  const mongoUri = getMongoUri();

  await mongoose.connect(mongoUri);
  try {
    const db = mongoose.connection.db;
    if (!db) {
      throw new Error('Database connection is not ready.');
    }

    const dbName = db.databaseName;
    const collections = await db
      .listCollections({}, { nameOnly: true })
      .toArray();
    const userCollections = collections.filter(
      (collection) => !collection.name.startsWith('system.'),
    );

    await db.dropDatabase();

    console.info(
      `Database "${dbName}" cleared completely (${userCollections.length} collection(s) dropped).`,
    );
  } finally {
    await mongoose.disconnect();
  }
}

cleanDatabase().catch((error) => {
  console.error(`Database clean failed: ${error.message}`);
  process.exitCode = 1;
});
