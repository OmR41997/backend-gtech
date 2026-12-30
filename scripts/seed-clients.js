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

function makePublicId(index) {
  return `CLT-${String(index + 1).padStart(4, '0')}`;
}

const CLIENTS = [
  {
    name: 'Dahua Technology',
    logo: '/assets/images/clients/client1.jpg',
    website: 'https://www.dahuasecurity.com',
    industry: 'Security & Surveillance',
    description:
      'Video-centric smart IoT solutions and professional surveillance technology partner.',
    country: 'China',
  },
  {
    name: 'Hikvision',
    logo: '/assets/images/clients/client2.jpg',
    website: 'https://www.hikvision.com',
    industry: 'Security & Surveillance',
    description:
      'Intelligent video surveillance, IP cameras, and integrated security products partner.',
    country: 'China',
  },
  {
    name: 'CP Plus',
    logo: '/assets/images/clients/client3.jpg',
    website: 'https://www.cpplusworld.com',
    industry: 'Security & Surveillance',
    description:
      'End-to-end CCTV, access control, and security solutions tailored for Indian enterprises.',
    country: 'India',
  },
  {
    name: 'Zicom',
    logo: '/assets/images/clients/client4.jpg',
    website: 'https://www.zicom.com',
    industry: 'Security & Surveillance',
    description:
      'Electronic security systems, intrusion detection, and monitoring solutions partner.',
    country: 'India',
  },
  {
    name: 'Hi-Focus',
    logo: '/assets/images/clients/client5.jpg',
    website: 'https://www.hifocuscctv.com',
    industry: 'Security & Surveillance',
    description:
      'Commercial CCTV cameras, DVR/NVR hardware, and surveillance ecosystem partner.',
    country: 'India',
  },
  {
    name: 'Bosch',
    logo: '/assets/images/clients/client6.jpg',
    website: 'https://www.bosch.com',
    industry: 'Technology & Engineering',
    description:
      'Global engineering and security technology partner delivering reliable commercial systems.',
    country: 'Germany',
  },
  {
    name: 'Vantage',
    logo: '/assets/images/clients/client7.jpg',
    website: 'https://www.vantagesecurity.com',
    industry: 'Security & Surveillance',
    description:
      'Integrated security solutions spanning video surveillance, access control, and alarms.',
    country: 'India',
  },
  {
    name: 'Vintron',
    logo: '/assets/images/clients/client8.jpg',
    website: 'https://www.vintroninformatics.com',
    industry: 'IT & Hardware',
    description:
      'Indian IT hardware and surveillance equipment manufacturer supporting commercial deployments.',
    country: 'India',
  },
  {
    name: 'Sony',
    logo: '/assets/images/clients/client9.jpg',
    website: 'https://www.sony.com',
    industry: 'Electronics',
    description:
      'Global imaging, electronics, and professional video technology partner.',
    country: 'Japan',
  },
  {
    name: 'Samsung',
    logo: '/assets/images/clients/client10.jpg',
    website: 'https://www.samsung.com',
    industry: 'Electronics',
    description:
      'Global technology partner for commercial displays, electronics, and enterprise hardware.',
    country: 'South Korea',
  },
];

function createClientModel() {
  const { Schema } = mongoose;
  const clientSchema = new Schema(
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
      logo: { type: String, trim: true, default: null },
      website: { type: String, trim: true, default: null },
      industry: { type: String, trim: true, default: null },
      description: { type: String, trim: true, default: null },
      contactPerson: { type: String, trim: true, default: null },
      email: { type: String, trim: true, lowercase: true, default: null },
      phone: { type: String, trim: true, default: null },
      country: { type: String, trim: true, default: null },
      status: {
        type: String,
        enum: ['active', 'inactive'],
        default: 'active',
      },
    },
    { collection: 'clients', id: false, timestamps: true },
  );

  return mongoose.models.Client || mongoose.model('Client', clientSchema);
}

async function seedClients() {
  loadEnvironmentFile();
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    throw new Error('MONGODB_URI must be set before running seed-clients.');
  }

  const Client = createClientModel();
  await mongoose.connect(mongoUri);

  try {
    let created = 0;
    let updated = 0;

    for (let index = 0; index < CLIENTS.length; index += 1) {
      const item = CLIENTS[index];
      const slug = slugify(item.name);
      const id = makePublicId(index);

      const result = await Client.updateOne(
        { slug },
        {
          $set: {
            name: item.name,
            slug,
            logo: item.logo ?? null,
            website: item.website ?? null,
            industry: item.industry ?? null,
            description: item.description ?? null,
            contactPerson: null,
            email: null,
            phone: null,
            country: item.country ?? null,
            status: 'active',
          },
          $setOnInsert: { id },
        },
        { upsert: true, runValidators: true },
      );

      if (result.upsertedCount > 0) created += 1;
      else updated += 1;
    }

    const total = await Client.countDocuments();
    console.info(
      `Clients seed completed: ${created} inserted, ${updated} updated (${total} total in DB).`,
    );
  } finally {
    await mongoose.disconnect();
  }
}

seedClients().catch((error) => {
  console.error(`Clients seed failed: ${error.message}`);
  process.exitCode = 1;
});
