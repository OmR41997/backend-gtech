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

function makePublicId(category, index) {
  const code = category === 'software' ? 'SW' : 'HW';
  return `PRD-${code}-${String(index + 1).padStart(4, '0')}`;
}

const SOFTWARE_PRODUCTS = [
  {
    slug: 'speed-plus',
    name: 'Trading Management Software',
    subCategory: 'Accounting & Inventory',
    imageUrl: '/assets/images/products/Speed Plus Splash.jpg',
    imageAlt: 'Trading Management Software interface preview',
    summary:
      'Complete financial accounting software with billing, stock management, replacements, and customizable reporting for traders.',
    features: [
      'Configure your own bill format',
      'Complete financial accounting with stock management, billing, replacements & customer service',
      'No prior accounting or computer training required',
      'Advanced filter technology to generate customized reports',
      'Attractive, user-friendly interface',
    ],
    note: 'Supporting DLL file is required to run desktop installations.',
    platforms: ['desktop'],
    isFeatured: true,
  },
  {
    slug: 'i-genius',
    name: 'School Management Software',
    subCategory: 'Education ERP',
    imageUrl: '/assets/images/products/school-management.jpg',
    imageAlt: 'School Management Software interface preview',
    summary:
      'End-to-end school administration system covering admissions, fee structures, transport charges, security rights, and parent communication.',
    features: [
      'Configure your own bill format and maintain records of admissions, fees, and route-wise transport charges',
      'Very easy to implement across staff teams',
      'Design flexible fee structures',
      'Retain privacy with high-security user rights',
      'Send birthday wishes to students and parents for stronger relationships',
      'Boost administrative profitability and efficiency',
    ],
    note: 'Supporting DLL file is required to run desktop installations.',
    platforms: ['desktop'],
    isFeatured: true,
  },
  {
    slug: 'garment-store',
    name: 'Garment Store Management Software',
    subCategory: 'Retail & POS',
    imageUrl: '/assets/images/products/garment-store.jpg',
    imageAlt: 'Garment Store Management Software interface preview',
    summary:
      'Fast barcode-based billing, financial accounting, and tag printing built for high-volume apparel and retail showrooms.',
    features: [
      'Flexible workflows adaptable to daily retail changes',
      'Financial accounts with inventory, barcode-based billing, and easy banking',
      'No specialized accounting knowledge required',
      'Built to handle heavy customer rush quickly',
      'Design your own invoice format',
      'Granular user permissions for view, edit, and delete actions',
      'Reduce recurring barcode tag printing costs',
    ],
    note: 'Supporting DLL file is required to run desktop installations.',
    platforms: ['desktop'],
    isFeatured: true,
  },
  {
    slug: 'hotel-restaurant',
    name: 'Hotel-Restaurant Management Software',
    subCategory: 'Hospitality',
    imageUrl: '/assets/images/products/hotel-software.jpg',
    imageAlt: 'Hotel-Restaurant Management Software interface preview',
    summary:
      'Hospitality management suite covering reservations, direct check-ins, webcam guest capture, inventory automation, and billing.',
    features: [
      'Complete digital gallery of hotel rooms and facilities',
      'Direct check-in or seamless conversion from reservation',
      'Capture visitor snapshots using a connected webcam',
      'Complete inventory automation',
      'Clear, professional, customizable invoicing',
      'Flexible payment modes: cash, bank, corporate, or travel agent',
    ],
    note: 'Supporting DLL file is required to run desktop installations.',
    platforms: ['desktop'],
    isFeatured: true,
  },
  {
    slug: 'miracle',
    name: 'Medical Management Software',
    subCategory: 'Pharmacy & Healthcare',
    imageUrl: '/assets/images/products/Miracle-Background.jpg',
    imageAlt: 'Medical Management Software interface preview',
    summary:
      'Dedicated pharmacy and medical store ERP with batch creation, expiry/stock tracking, party-wise discounts, and integrated CRM.',
    features: [
      'Quick product and stock reference available directly during sales',
      'Adjust sale return challans seamlessly in sale entries',
      'Create new batches on the spot',
      'Apply multiple discounts per sale bill',
      'Manage company-wise and party-wise discount rules',
      'Rapid sales bill lookup and real-time stock valuation',
      'Integrated accounts, CRM, and tax reporting',
    ],
    note: 'Supporting DLL file is required to run desktop installations.',
    platforms: ['desktop'],
    isFeatured: true,
  },
  {
    slug: 'pathology-management',
    name: 'Pathology Management Software',
    subCategory: 'Diagnostic Lab',
    imageUrl: '/assets/images/products/pathalogy.jpg',
    imageAlt: 'Pathology Management Software interface preview',
    summary:
      'Compact, secure diagnostic lab management software for patient records, accurate test reports, and zero-redundancy data storage.',
    features: [
      'Maintain complete patient records and lab history',
      'Simple, intuitive interface requiring minimal training',
      'Generate accurate, printable diagnostic test reports',
      'Compact and secure database storage without cluttered loose files',
      'Minimizes data redundancy and human errors',
    ],
    note: 'Supporting DLL file is required to run desktop installations.',
    platforms: ['desktop'],
    isFeatured: true,
  },
  {
    slug: 'emerald',
    name: 'Tent Management Software',
    subCategory: 'Rental & Events',
    imageUrl: '/assets/images/products/tent-catering.jpg',
    imageAlt: 'Tent Management Software interface preview',
    summary:
      'Smart Emerald ERP for tent and catering rental businesses to manage party-wise agreements, hire stock, breakage, and rental billing.',
    features: [
      'Eliminates manual diaries for party-wise rate agreements',
      'Tracks own stock, party stock, hire stock, excess, and breakage item-wise and size-wise',
      'Generates accurate rental bills automatically',
      'Delivers actionable management reports beyond manual bookkeeping',
      'Full control through role-based user rights',
    ],
    note: 'Supporting DLL file is required to run desktop installations.',
    platforms: ['desktop'],
    isFeatured: false,
  },
  {
    slug: 'red-apple',
    name: 'Red Apple 10.0',
    subCategory: 'Mandi & Produce Trading',
    imageUrl: '/assets/images/products/Red-Apple.jpg',
    imageAlt: 'Red Apple 10.0 interface preview',
    summary:
      'Specialized mandi and produce trading software for crates, lot/store stock, supplier rate/weight adjustments, and commission accounting.',
    features: [
      'Effortless supplier rate and weight adjustment',
      'Track crates during sales, stock lot-wise/store-wise, commission, market fees, and laga automatically',
      'Monitor customer dues to reduce bad debt risk',
      'Professional customizable bill formats',
      'Simple workflow requiring no accounting background',
      'All-in-one collection reports beyond opening and closing balances',
    ],
    note: 'Supporting DLL file is required to run desktop installations.',
    version: '10.0',
    platforms: ['desktop'],
    isFeatured: false,
  },
  {
    slug: 'my-library',
    name: 'Library Management Software',
    subCategory: 'Education ERP',
    imageUrl: '/assets/images/products/library.jpg',
    imageAlt: 'Library Management Software interface preview',
    summary:
      'Straightforward cataloging and circulation software for schools, colleges, and community libraries.',
    features: [
      'New book cataloging and entry',
      'Member library card registration',
      'Category and group creation',
      'Pending book and overdue tracking',
      'Book list, issue register, receipt register, and ledger reports',
    ],
    note: 'Supporting DLL file is required to run desktop installations.',
    platforms: ['desktop'],
    isFeatured: false,
  },
  {
    slug: 'milky',
    name: 'Dairy Management Software',
    subCategory: 'Dairy & Agriculture',
    imageUrl: '/assets/images/products/dairy-management.jpg',
    imageAlt: 'Dairy Management Software interface preview',
    summary:
      'Hardware-integrated dairy software supporting Ultra Eko Milk analyzers, automated weighing scales, and Excel-like rate lists.',
    features: [
      'Integration with Ultra Eko Milk testing machine',
      'Clean, approachable interface for non-technical operators',
      'Configure milk rate lists directly like Excel or import worksheets',
      'Automatic weight capture from digital weighing scales',
      'Unified stock and financial books with minimal training required',
    ],
    note: 'Supporting DLL file is required to run desktop installations.',
    platforms: ['desktop'],
    isFeatured: false,
  },
  {
    slug: 'clean-machine',
    name: 'Laundry Management Software',
    subCategory: 'Service Operations',
    imageUrl: '/assets/images/products/loundary.jpg',
    imageAlt: 'Laundry Management Software interface preview',
    summary:
      'End-to-end laundry and dry-cleaning system featuring tag printing, status tracking, customer photo capture, and automated SMS alerts.',
    features: [
      'Order booking and delivery management',
      'Tag printing on buckram using standard inkjet printers',
      'Track orders in processing and mark ready for delivery in one click',
      'Automated SMS alerts at booking, processing, ready, and delivery stages',
      'Custom rate list setup and simple accounting',
      'Optional customer photo capture at booking and delivery',
    ],
    note: 'Supporting DLL file is required to run desktop installations.',
    platforms: ['desktop'],
    isFeatured: false,
  },
  {
    slug: 'vision',
    name: 'Loan Management Software',
    subCategory: 'Finance & NBFC',
    imageUrl: '/assets/images/products/loan-management.jpg',
    imageAlt: 'Loan Management Software interface preview',
    summary:
      'NBFC and finance management software tracking customer loans, hypothecated vehicle records, reminders, and late-payment penalties.',
    features: [
      'Designed for Non-Banking Finance Companies (NBFCs)',
      'Maintain customer and hypothecated vehicle records',
      'Automated insurance and permit renewal reminders',
      'Automatic fine and penalty calculation on overdue accounts',
    ],
    note: 'Supporting DLL file is required to run desktop installations.',
    platforms: ['desktop'],
    isFeatured: false,
  },
  {
    slug: 'courier',
    name: 'Courier Management Software',
    subCategory: 'Logistics & Warehouse',
    imageUrl: '/assets/images/products/courier-management.jpg',
    imageAlt: 'Courier Management Software interface preview',
    summary:
      'Logistics and warehouse stock management tracking lot numbers, rack locations, inward/outward challans, and internal transfers.',
    features: [
      'Track customer stock lot-wise and rack-wise',
      'Record material inward and outward challans',
      'Track stock shifting from one rack to another',
    ],
    note: 'Supporting DLL file is required to run desktop installations.',
    platforms: ['desktop'],
    isFeatured: false,
  },
  {
    slug: 'milky-enterprise',
    name: 'Milky Enterprise',
    subCategory: 'Dairy & Agriculture',
    imageUrl: '/assets/images/products/Milky-Enterprise.jpg',
    imageAlt: 'Milky Enterprise interface preview',
    summary:
      'Chilling-plant edition for managing route-wise milk collection, FAT/SNF rate charts, supplier billing, and commissions.',
    features: [
      'Built for milk chilling plants to manage route-wise supplier collection',
      'Generate periodical supplier settlement bills',
      'Automatic commission calculation and entry',
      'FAT / SNF-wise rate list configuration',
      'Fully integrated with financial accounts',
    ],
    note: 'Supporting DLL file is required to run desktop installations.',
    platforms: ['desktop'],
    isFeatured: false,
  },
  {
    slug: 'bliss',
    name: 'Church Management Software',
    subCategory: 'Community & Nonprofit',
    imageUrl: '/assets/images/products/church-management.jpg',
    imageAlt: 'Church Management Software interface preview',
    summary:
      'Community and administration software covering membership directories, family relationships, events, and integrated pledge accounting.',
    features: [
      'Manage membership details, family relationships, birthdays, anniversaries, groups, and interests',
      'Pledge and giving management fully integrated with financial accounting',
    ],
    note: 'Supporting DLL file is required to run desktop installations.',
    platforms: ['desktop'],
    isFeatured: false,
  },
  {
    slug: 'focus-plus',
    name: 'Coaching Management Software',
    subCategory: 'Education ERP',
    imageUrl: '/assets/images/products/focus-plus-Splash.jpg',
    imageAlt: 'Coaching Management Software interface preview',
    summary:
      'Institute management suite handling student inquiries, admissions with photos, fee collection, attendance, and full accounting.',
    features: [
      'Manage daily inquiries, student records, photo admissions, and fee collection',
      'Full accounting up to Balance Sheet with Day Book, Ledger, Cash Book, Trial Balance, and drill-down reports',
      'One-tap absent/leave attendance with automated summary reports',
    ],
    note: 'Supporting DLL file is required to run desktop installations.',
    platforms: ['desktop'],
    isFeatured: false,
  },
];

const HARDWARE_PRODUCTS = [
  {
    slug: 'cctv',
    name: 'CCTV Camera',
    subCategory: 'Surveillance',
    imageUrl: '/assets/images/team/cctv.jpg',
    imageAlt: 'CCTV Camera',
    summary:
      'High-definition AHD surveillance cameras delivering crisp color imaging, progressive scan clarity, and infrared night vision.',
    features: [
      'High-resolution real-time video with true color reproduction',
      'AHD lossless video output',
      'CMOS progressive scan for sharp motion capture',
      '10–20m infrared night vision distance',
    ],
    variants: [
      {
        name: 'ASM-AHD-WB13L2',
        sku: null,
        imageUrl: '/assets/images/products/cctv1.jpg',
        specs: [
          '720P / 960P real-time image, high resolution, true color',
          'AHD lossless video output',
          'CMOS progressive scan for moving objects',
          '10 ~ 20m IR night view distance',
        ],
      },
      {
        name: 'ASM-AHD-WG13L2',
        sku: null,
        imageUrl: '/assets/images/products/cctv1.jpg',
        specs: [
          '960P real-time image, high resolution, true color',
          'AHD lossless video output',
          'CMOS progressive scan',
          '10 ~ 20m IR night view distance',
        ],
      },
    ],
    isFeatured: true,
  },
  {
    slug: 'ip-camera',
    name: 'IP Camera',
    subCategory: 'Surveillance',
    imageUrl: '/assets/images/team/ip-camera.jpg',
    imageAlt: 'IP Camera',
    summary:
      'Network-ready HD IP surveillance cameras with ICR day/night filters, digital WDR, and 3D noise reduction.',
    features: [
      '720P (1280×720) real-time encoding',
      'ICR infrared filter for automatic day/night switching',
      '10–20m night vision range',
      '3D noise reduction and digital WDR',
    ],
    variants: [
      {
        name: 'TI-IP 9DPEIR1',
        sku: null,
        imageUrl: '/assets/images/products/cctv1.jpg',
        specs: [
          '720P (1280×720) real-time encoding',
          'ICR infrared filter for day/night function',
          '10–20m night vision range',
          '3D noise reduction & digital WDR',
        ],
      },
      {
        name: 'TI IP-9DIR1',
        sku: null,
        imageUrl: '/assets/images/products/cctv1.jpg',
        specs: [
          '720P (1280×720) real-time encoding',
          'ICR infrared filter for day/night function',
          '10–20m night vision range',
          '3D noise reduction & digital WDR',
        ],
      },
    ],
    isFeatured: true,
  },
  {
    slug: 'dvr',
    name: 'DVR',
    subCategory: 'Surveillance',
    imageUrl: '/assets/images/team/dvr.jpg',
    imageAlt: 'Digital Video Recorder (DVR)',
    summary:
      'Multi-channel AHD digital video recorders with flexible recording schedules and simultaneous multi-user remote monitoring.',
    features: [
      '4CH and 8CH AHD video input options',
      '1080P / 720P / WD1 / D1 recording modes',
      'Multi-mode recording: manual, timer, and motion detection',
      'Multi-user simultaneous online viewing',
    ],
    variants: [
      {
        name: 'T9104',
        sku: null,
        imageUrl: '/assets/images/products/dvr1.jpg',
        specs: [
          '4 CH AHD video input, 720P / WD1 / D1 recording',
          'Supports 1 CH IPC 720P recording',
          'Multi-mode recording: manual / timer / motion',
        ],
      },
      {
        name: 'T9108',
        sku: null,
        imageUrl: '/assets/images/products/dvr1.jpg',
        specs: [
          '8 CH AHD video input, 1080P / 720P / WD1 recording',
          'Multi-mode recording: manual / timer / motion',
          'Multi-user online simultaneously',
        ],
      },
    ],
    isFeatured: true,
  },
  {
    slug: 'power-supply',
    name: 'Power Supply',
    subCategory: 'Power & Accessories',
    imageUrl: '/assets/images/team/power-suppply.jpg',
    imageAlt: 'CCTV Power Supply',
    summary:
      'Regulated DC 12V multi-channel CCTV power supply boxes with individual channel protection and LED status indicators.',
    features: [
      '4, 8, and 16 channel individual protected outputs',
      'Regulated DC 12V output',
      'Individual power status LEDs',
      'High efficiency and low energy consumption',
    ],
    variants: [
      {
        name: '4 CH Power Supply — A2-PS104',
        sku: 'A2-PS104',
        imageUrl: '/assets/images/products/power.jpg',
        specs: [
          '4 CH individual protected outputs',
          'Output DC 12V',
          'Individual power LED',
          'High efficiency & low energy consumption',
        ],
      },
      {
        name: '8 CH Power Supply — A2-PS108',
        sku: 'A2-PS108',
        imageUrl: '/assets/images/products/power.jpg',
        specs: [
          '8 CH individual protected outputs',
          'Output DC 12V',
          'Individual power LED',
          'High efficiency & low energy consumption',
        ],
      },
      {
        name: '16 CH Power Supply — A2-PS116',
        sku: 'A2-PS116',
        imageUrl: '/assets/images/products/power.jpg',
        specs: [
          '16 CH individual protected outputs',
          'Output DC 12V',
          'Individual power LED',
          'High efficiency & low energy consumption',
        ],
      },
    ],
    isFeatured: true,
  },
  {
    slug: 'biometric-machine',
    name: 'Biometric Machine',
    subCategory: 'Access Control',
    imageUrl: '/assets/images/team/biometric.jpg',
    imageAlt: 'Biometric Attendance Machine',
    summary:
      'Standalone fingerprint time-attendance and door access-control terminals for offices, schools, factories, and institutions.',
    features: [
      'Standalone fingerprint time-attendance and access control',
      'Ideal for offices, factories, schools, and hospitals',
      'Fast employee verification and attendance reporting',
      'Multiple hardware series available based on user capacity',
    ],
    variants: [
      {
        name: 'S-B100 / S-B100B / S-B100C / S-B100CB',
        sku: null,
        imageUrl: '/assets/images/products/boi1.jpg',
        specs: [
          'Time attendance cum access control terminal',
          'Contact us for full technical datasheet and pricing',
        ],
      },
      {
        name: 'S-B30C / S-B30CB',
        sku: null,
        imageUrl: '/assets/images/products/boi2.jpg',
        specs: [
          'Standalone time attendance cum access control',
          'Contact us for full technical datasheet and pricing',
        ],
      },
      {
        name: 'S-B40C / S-B40CB',
        sku: null,
        imageUrl: '/assets/images/products/boi3.jpg',
        specs: [
          'Standalone time attendance cum access control',
          'Contact us for full technical datasheet and pricing',
        ],
      },
      {
        name: 'S-B300 Series',
        sku: null,
        imageUrl: '/assets/images/products/boi4.jpg',
        specs: [
          'Standalone time attendance cum access control',
          'Contact us for full technical datasheet and pricing',
        ],
      },
      {
        name: 'S-B400C / S-B400CB',
        sku: null,
        imageUrl: '/assets/images/products/boi5.jpg',
        specs: [
          'Standalone time attendance cum access control',
          'Contact us for full technical datasheet and pricing',
        ],
      },
    ],
    isFeatured: true,
  },
  {
    slug: 'video-door-phone',
    name: 'Video Door Phone',
    subCategory: 'Access Control',
    imageUrl: '/assets/images/team/video-phone.jpg',
    imageAlt: 'Video Door Phone',
    summary:
      'Color LCD hands-free video intercom systems with infrared outdoor cameras and full-duplex two-way communication.',
    features: [
      'Crisp color LCD indoor monitor options (3.5" & 7")',
      '1/3" CCD outdoor camera with IR night vision',
      'Sensitive microphone and hands-free full-duplex audio',
      'Self-monitoring and relay output support',
    ],
    variants: [
      {
        name: 'E-W7',
        sku: null,
        imageUrl: '/assets/images/products/video1.jpg',
        specs: [
          '7" Color LCD Display',
          'Potential-free relay output',
          'Self-monitoring feature',
          '1/3" CCD camera with IR',
          'Sensitive microphone & full duplex communication',
        ],
      },
      {
        name: 'E-WVP',
        sku: null,
        imageUrl: '/assets/images/products/video2.jpg',
        specs: [
          '3.5" Color LCD Display',
          'Self-monitoring feature',
          '1/3" CCD camera with IR',
          'Full duplex hands-free communication',
        ],
      },
    ],
    isFeatured: true,
  },
  {
    slug: 'printer',
    name: 'Printer',
    subCategory: 'IT Peripherals',
    imageUrl: '/assets/images/about/dc2.png',
    imageAlt: 'Thermal, Barcode and Office Printers',
    summary:
      'Thermal receipt printers, barcode printers, inkjet, and laser printers configured for retail billing, labels, and office workflows.',
    features: [
      'Thermal POS billing printers and barcode tag printers',
      'Office laser and inkjet printer supply & setup',
      'Seamless driver setup with Gtech billing software',
    ],
    note: 'Call or contact our Bilaspur office for current models and pricing.',
    variants: [],
    isFeatured: false,
  },
  {
    slug: 'desktop',
    name: 'Desktop',
    subCategory: 'IT Peripherals',
    imageUrl: '/assets/images/about/dc3.png',
    imageAlt: 'Office Desktop Computers',
    summary:
      'Reliable office desktop computers and workstation configurations tailored for accounting, retail POS, and software deployment.',
    features: [
      'Custom desktop assemblies for office and POS counters',
      'Pre-configured OS, networking, and utility drivers',
      'Local warranty guidance and technical support',
    ],
    note: 'Call or contact our Bilaspur office for current configurations and pricing.',
    variants: [],
    isFeatured: false,
  },
];

function createProductModel() {
  const { Schema } = mongoose;
  const variantSchema = new Schema(
    {
      name: { type: String, required: true, trim: true },
      sku: { type: String, trim: true, default: null },
      imageUrl: { type: String, required: true, trim: true },
      specs: { type: [String], default: [] },
    },
    { _id: false },
  );

  const productSchema = new Schema(
    {
      id: { type: String, required: true, unique: true, trim: true },
      category: {
        type: String,
        required: true,
        enum: ['hardware', 'software'],
      },
      subCategory: { type: String, trim: true, default: null },
      name: { type: String, required: true, trim: true },
      slug: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
      },
      imageUrl: { type: String, required: true, trim: true },
      imageAlt: { type: String, trim: true, default: null },
      summary: { type: String, required: true, trim: true },
      features: { type: [String], default: [] },
      note: { type: String, trim: true, default: null },
      isFeatured: { type: Boolean, default: false },
      order: { type: Number, default: 0, min: 0 },
      status: {
        type: String,
        enum: ['active', 'inactive'],
        default: 'active',
      },
      // Software-specific
      version: { type: String, trim: true, default: null },
      platforms: {
        type: [String],
        enum: ['desktop', 'web', 'mobile', 'cloud'],
        default: [],
      },
      downloadUrl: { type: String, trim: true, default: null },
      demoUrl: { type: String, trim: true, default: null },
      systemRequirements: { type: [String], default: [] },
      // Hardware-specific
      brand: { type: String, trim: true, default: null },
      warranty: { type: String, trim: true, default: null },
      variants: { type: [variantSchema], default: [] },
    },
    { collection: 'products', id: false, timestamps: true },
  );

  return mongoose.models.Product || mongoose.model('Product', productSchema);
}

async function seedProducts() {
  loadEnvironmentFile();
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    throw new Error('MONGODB_URI must be set before running seed-products.');
  }

  const Product = createProductModel();
  await mongoose.connect(mongoUri);

  try {
    const records = [
      ...SOFTWARE_PRODUCTS.map((item, index) => ({
        id: makePublicId('software', index),
        category: 'software',
        subCategory: item.subCategory ?? null,
        name: item.name,
        slug: item.slug,
        imageUrl: item.imageUrl,
        imageAlt: item.imageAlt ?? null,
        summary: item.summary,
        features: item.features ?? [],
        note: item.note ?? null,
        isFeatured: Boolean(item.isFeatured),
        order: index,
        status: 'active',
        version: item.version ?? null,
        platforms: item.platforms ?? [],
        downloadUrl: null,
        demoUrl: null,
        systemRequirements: [],
        brand: null,
        warranty: null,
        variants: [],
      })),
      ...HARDWARE_PRODUCTS.map((item, index) => ({
        id: makePublicId('hardware', index),
        category: 'hardware',
        subCategory: item.subCategory ?? null,
        name: item.name,
        slug: item.slug,
        imageUrl: item.imageUrl,
        imageAlt: item.imageAlt ?? null,
        summary: item.summary,
        features: item.features ?? [],
        note: item.note ?? null,
        isFeatured: Boolean(item.isFeatured),
        order: index,
        status: 'active',
        version: null,
        platforms: [],
        downloadUrl: null,
        demoUrl: null,
        systemRequirements: [],
        brand: null,
        warranty: null,
        variants: item.variants ?? [],
      })),
    ];

    let created = 0;
    let updated = 0;

    for (const record of records) {
      const { id, ...fields } = record;
      const result = await Product.updateOne(
        { slug: record.slug },
        {
          $set: fields,
          $setOnInsert: { id },
        },
        { upsert: true, runValidators: true },
      );
      if (result.upsertedCount > 0) created += 1;
      else updated += 1;
    }

    const total = await Product.countDocuments();
    console.info(
      `Products seed completed: ${created} inserted, ${updated} updated (${total} total in DB).`,
    );
  } finally {
    await mongoose.disconnect();
  }
}

seedProducts().catch((error) => {
  console.error(`Products seed failed: ${error.message}`);
  process.exitCode = 1;
});
