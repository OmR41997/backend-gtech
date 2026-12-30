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

const HERO_SLIDES = [
  {
    id: 'HRO-MYA2Q5C7-OLX2T',
    category: 'Complete',
    title: 'CCTV & Security Solutions',
    subtitle: 'Surveillance  |  Access Control  |  Monitoring  |  Installation',
    imageUrl:
      'https://res.cloudinary.com/niefrrkx/image/upload/v1798630889/hero-high-tech-security-camera-monitoring-setup.png',
    imageAlt:
      'Bullet, dome, and PTZ CCTV cameras with 4-camera monitoring display and DVR recorder',
    ctaLabel: 'Explore Security Products',
    ctaHref: '/products#hardware',
    textAlignment: 'left',
    order: 0,
    status: 'active',
  },
  {
    id: 'HRO-SHOWCASE-01',
    category: 'Smart Surveillance',
    title: 'Complete Security & Surveillance Solutions',
    subtitle:
      'HD & IP CCTV cameras, NVR systems, and live 4-camera monitoring for homes, offices, and institutions.',
    imageUrl:
      'https://res.cloudinary.com/niefrrkx/image/upload/v1798630894/hero-modern-CCTV-security-system-showcase.png',
    imageAlt:
      'Modern CCTV security system showcase with bullet, dome, and PTZ cameras, 4-camera display, and NVR',
    ctaLabel: 'Explore Security Products',
    ctaHref: '/products#hardware',
    textAlignment: 'left',
    order: 1,
    status: 'active',
  },
  {
    id: 'HRO-OUTDOOR-02',
    category: 'Commercial Grade',
    title: 'Reliable Outdoor CCTV & Wall-Mount Cameras',
    subtitle:
      'Weatherproof bullet and dome surveillance cameras with professional installation and local AMC support.',
    imageUrl:
      'https://res.cloudinary.com/niefrrkx/image/upload/v1798630889/hero-modern-CCTV-cameras-on-building-wall.png',
    imageAlt:
      'Weatherproof bullet and dome CCTV cameras mounted on a commercial building wall',
    ctaLabel: 'Explore Security Products',
    ctaHref: '/products#hardware',
    textAlignment: 'left',
    order: 2,
    status: 'active',
  },
];

async function seedHeroes() {
  loadEnvironmentFile();
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    throw new Error('MONGODB_URI must be set before running seed-heroes.');
  }

  await mongoose.connect(mongoUri);
  try {
    const col = mongoose.connection.collection('heroes');
    const now = new Date();
    let created = 0;
    let updated = 0;

    for (const slide of HERO_SLIDES) {
      const result = await col.updateOne(
        { id: slide.id },
        {
          $set: { ...slide, updatedAt: now },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true },
      );
      if (result.upsertedCount > 0) created += 1;
      else updated += 1;
    }

    const active = await col
      .find({ status: 'active' })
      .sort({ order: 1 })
      .toArray();
    console.info(
      `Heroes seed completed: ${created} inserted, ${updated} updated (${active.length} active in DB).`,
    );
    console.info(
      JSON.stringify(
        active.map((r) => ({
          id: r.id,
          category: r.category,
          title: r.title,
          order: r.order,
          textAlignment: r.textAlignment,
          imageUrl: r.imageUrl,
        })),
        null,
        2,
      ),
    );
  } finally {
    await mongoose.disconnect();
  }
}

seedHeroes().catch((error) => {
  console.error(`Heroes seed failed: ${error.message}`);
  process.exitCode = 1;
});
