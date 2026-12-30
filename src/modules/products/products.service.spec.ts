import { StatusEnum } from '@common/enums/status.enum';
import { User } from '@module/users/schemas/user.schema';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import {
  ProductCategoryEnum,
  SoftwarePlatformEnum,
} from './enums/product.enum';
import { CategoriesService } from './categories.service';
import { ProductsService } from './products.service';
import { Product } from './schemas/product.schema';

const makeQuery = <T>(value: T) => ({
  exec: jest.fn().mockResolvedValue(value),
  sort: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  lean: jest.fn().mockReturnThis(),
});

const makeProductDoc = (overrides: Record<string, unknown> = {}) => {
  const data = {
    _id: new Types.ObjectId(),
    id: 'PRD-TEST-1',
    category: ProductCategoryEnum.SOFTWARE,
    subCategory: 'Accounting & Inventory',
    name: 'Trading Management Software',
    slug: 'speed-plus',
    imageUrl: '/assets/images/products/Speed Plus Splash.jpg',
    imageAlt: null,
    summary: 'Financial accounting software for traders.',
    features: ['Custom bill format'],
    note: null,
    isFeatured: false,
    order: 0,
    status: StatusEnum.ACTIVE,
    version: '10.0',
    platforms: [SoftwarePlatformEnum.DESKTOP],
    downloadUrl: null,
    demoUrl: null,
    systemRequirements: [],
    brand: null,
    warranty: null,
    variants: [],
    ...overrides,
  };
  return {
    ...data,
    toObject: () => ({ ...data }),
  };
};

describe('ProductsService', () => {
  let service: ProductsService;
  let productModel: {
    create: jest.Mock;
    find: jest.Mock;
    countDocuments: jest.Mock;
    findById: jest.Mock;
    findOne: jest.Mock;
    findByIdAndUpdate: jest.Mock;
    findByIdAndDelete: jest.Mock;
  };
  let userModel: {
    findById: jest.Mock;
    findOne: jest.Mock;
  };

  beforeEach(async () => {
    productModel = {
      create: jest.fn().mockImplementation(async ([doc]) => [
        { ...doc, _id: new Types.ObjectId() },
      ]),
      find: jest.fn().mockReturnValue(makeQuery([])),
      countDocuments: jest.fn().mockReturnValue(makeQuery(0)),
      findById: jest.fn().mockReturnValue(makeQuery(null)),
      findOne: jest.fn().mockReturnValue(makeQuery(null)),
      findByIdAndUpdate: jest.fn().mockReturnValue(makeQuery(null)),
      findByIdAndDelete: jest.fn().mockReturnValue(makeQuery(null)),
    };
    userModel = {
      findById: jest.fn().mockReturnValue(makeQuery(null)),
      findOne: jest.fn().mockReturnValue(makeQuery(null)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: getModelToken(Product.name), useValue: productModel },
        { provide: getModelToken(User.name), useValue: userModel },
        {
          provide: CategoriesService,
          useValue: { resolveCategory: jest.fn() },
        },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
  });

  it('creates a software product with normalized slug and software fields', async () => {
    const actorId = new Types.ObjectId();
    userModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: actorId, id: 'USER_0001' }),
    );

    const result = await service.create(
      {
        category: ProductCategoryEnum.SOFTWARE,
        subCategory: 'Accounting & Inventory',
        name: 'Trading Management Software',
        imageUrl: '/assets/images/products/speed-plus.jpg',
        summary: 'Complete financial accounting software.',
        version: '10.0',
        platforms: [SoftwarePlatformEnum.DESKTOP, SoftwarePlatformEnum.WEB],
        systemRequirements: ['Windows 10+'],
      },
      'USER_0001',
    );

    expect(result.id).toMatch(/^PRD-/);
    expect(result.category).toBe(ProductCategoryEnum.SOFTWARE);
    expect(result.slug).toBeUndefined();
    expect(result.version).toBe('10.0');
    expect(result.platforms).toEqual([
      SoftwarePlatformEnum.DESKTOP,
      SoftwarePlatformEnum.WEB,
    ]);
    expect(result.variants).toEqual([]);
    expect(result.brand).toBeNull();
    expect(result.createdBy).toEqual(actorId);
  });

  it('creates a hardware product with variants, brand, and warranty', async () => {
    const result = await service.create({
      category: ProductCategoryEnum.HARDWARE,
      subCategory: 'Surveillance',
      name: 'CCTV Camera',
      imageUrl: '/assets/images/team/cctv.jpg',
      summary: 'High-definition AHD surveillance cameras.',
      brand: 'Gtech Security',
      warranty: '1 Year',
      variants: [
        {
          name: 'ASM-AHD-WB13L2',
          imageUrl: '/assets/images/products/cctv1.jpg',
          specs: ['720P / 960P real-time image'],
        },
      ],
    });

    expect(result.category).toBe(ProductCategoryEnum.HARDWARE);
    expect(result.slug).toBeUndefined();
    expect(result.brand).toBe('Gtech Security');
    expect(result.warranty).toBe('1 Year');
    expect(result.variants).toEqual([
      {
        name: 'ASM-AHD-WB13L2',
        sku: null,
        imageUrl: '/assets/images/products/cctv1.jpg',
        specs: ['720P / 960P real-time image'],
      },
    ]);
    expect(result.version).toBeNull();
    expect(result.platforms).toEqual([]);
  });

  it('rejects hardware-only fields when creating a software product', async () => {
    await expect(
      service.create({
        category: ProductCategoryEnum.SOFTWARE,
        name: 'School ERP',
        imageUrl: '/img.jpg',
        summary: 'School management software.',
        brand: 'Acme Hardware',
        variants: [
          {
            name: 'Model A',
            imageUrl: '/v.jpg',
            specs: ['Spec 1'],
          },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(productModel.create).not.toHaveBeenCalled();
  });

  it('rejects software-only fields when creating a hardware product', async () => {
    await expect(
      service.create({
        category: ProductCategoryEnum.HARDWARE,
        name: 'DVR',
        imageUrl: '/dvr.jpg',
        summary: 'Digital video recorder.',
        version: '2.0',
        platforms: [SoftwarePlatformEnum.DESKTOP],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(productModel.create).not.toHaveBeenCalled();
  });

  it('translates duplicate slug database error into ConflictException', async () => {
    productModel.create.mockRejectedValueOnce({
      code: 11000,
      keyPattern: { slug: 1 },
    });

    await expect(
      service.create({
        category: ProductCategoryEnum.SOFTWARE,
        name: 'Speed Plus',
        imageUrl: '/img.jpg',
        summary: 'Duplicate slug test.',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('filters findAll by category, featured flag, platform, search, and activeOnly', async () => {
    productModel.find.mockReturnValueOnce(makeQuery([makeProductDoc()]));
    productModel.countDocuments.mockReturnValueOnce(makeQuery(1));

    const result = await service.findAll(
      {
        category: ProductCategoryEnum.SOFTWARE,
        isFeatured: true,
        platform: SoftwarePlatformEnum.DESKTOP,
        search: 'trading',
        page: 1,
        limit: 10,
      },
      { activeOnly: true },
    );

    expect(productModel.find).toHaveBeenCalledWith(
      expect.objectContaining({
        status: StatusEnum.ACTIVE,
        category: ProductCategoryEnum.SOFTWARE,
        isFeatured: true,
        platforms: SoftwarePlatformEnum.DESKTOP,
        $or: expect.any(Array),
      }),
    );
    expect(result.meta.total).toBe(1);
    expect(result.data).toHaveLength(1);
  });

  it('finds product by slug and enforces activeOnly', async () => {
    const inactiveDoc = makeProductDoc({ status: StatusEnum.INACTIVE });
    productModel.findOne.mockReturnValueOnce(makeQuery(inactiveDoc));

    await expect(
      service.findOne('speed-plus', undefined, { activeOnly: true }),
    ).rejects.toThrow(NotFoundException);

    productModel.findOne.mockReturnValueOnce(makeQuery(inactiveDoc));
    const found = await service.findOne('speed-plus');
    expect(found.slug).toBe('speed-plus');
  });

  it('clears previous category fields when switching from hardware to software', async () => {
    const hardwareDoc = makeProductDoc({
      category: ProductCategoryEnum.HARDWARE,
      version: null,
      platforms: [],
      brand: 'Gtech',
      warranty: '1 Year',
      variants: [
        {
          name: 'M1',
          sku: null,
          imageUrl: '/m1.jpg',
          specs: ['Spec'],
        },
      ],
    });
    const updatedDoc = makeProductDoc({
      ...hardwareDoc.toObject(),
      category: ProductCategoryEnum.SOFTWARE,
      brand: null,
      warranty: null,
      variants: [],
      version: '1.0',
    });

    productModel.findOne.mockReturnValueOnce(makeQuery(hardwareDoc));
    productModel.findByIdAndUpdate.mockReturnValueOnce(makeQuery(updatedDoc));

    const result = await service.update('PRD-TEST-1', {
      category: ProductCategoryEnum.SOFTWARE,
      version: '1.0',
    });

    expect(productModel.findByIdAndUpdate).toHaveBeenCalledWith(
      hardwareDoc._id,
      {
        $set: expect.objectContaining({
          category: ProductCategoryEnum.SOFTWARE,
          version: '1.0',
          brand: null,
          warranty: null,
          variants: [],
        }),
      },
      expect.any(Object),
    );
    expect(result.category).toBe(ProductCategoryEnum.SOFTWARE);
  });

  it('removes a product and returns deleted metadata', async () => {
    const doc = makeProductDoc();
    productModel.findOne.mockReturnValueOnce(makeQuery(doc));
    productModel.findByIdAndDelete.mockReturnValueOnce(makeQuery(doc));

    const result = await service.remove('speed-plus');
    expect(result).toEqual({ deleted: true, id: 'PRD-TEST-1' });
  });

  it('delegates slug update to schema hook when updating name', async () => {
    const existingDoc = makeProductDoc({
      name: 'Trading Management Software',
      slug: 'trading-management-software',
    });
    const updatedDoc = makeProductDoc({
      ...existingDoc.toObject(),
      name: 'Retail Billing Suite',
      slug: 'retail-billing-suite',
    });

    productModel.findOne.mockReturnValueOnce(makeQuery(existingDoc));
    productModel.findByIdAndUpdate.mockReturnValueOnce(makeQuery(updatedDoc));

    const result = await service.update('PRD-TEST-1', {
      name: 'Retail Billing Suite',
    });

    expect(productModel.findByIdAndUpdate).toHaveBeenCalledWith(
      existingDoc._id,
      {
        $set: {
          name: 'Retail Billing Suite',
        },
      },
      expect.any(Object),
    );
    expect(result.slug).toBe('retail-billing-suite');
  });
});
