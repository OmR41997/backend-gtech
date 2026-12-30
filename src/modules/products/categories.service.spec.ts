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
import { CategoriesService } from './categories.service';
import { Category } from './schemas/category.schema';
import { Product } from './schemas/product.schema';

const makeQuery = <T>(value: T) => ({
  exec: jest.fn().mockResolvedValue(value),
  populate: jest.fn().mockReturnThis(),
  sort: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  lean: jest.fn().mockReturnThis(),
});

const makeCategoryDoc = (overrides: Record<string, unknown> = {}) => {
  const data = {
    _id: new Types.ObjectId(),
    id: 'CAT-TEST-1',
    name: 'Hardware',
    slug: 'hardware',
    parentId: null as Types.ObjectId | null,
    description: null as string | null,
    imageUrl: null as string | null,
    order: 0,
    status: StatusEnum.ACTIVE,
    ...overrides,
  };
  return {
    ...data,
    toObject: () => ({ ...data }),
  };
};

describe('CategoriesService', () => {
  let service: CategoriesService;
  let categoryModel: {
    create: jest.Mock;
    find: jest.Mock;
    countDocuments: jest.Mock;
    findById: jest.Mock;
    findOne: jest.Mock;
    findByIdAndUpdate: jest.Mock;
    findByIdAndDelete: jest.Mock;
  };
  let productModel: {
    countDocuments: jest.Mock;
  };
  let userModel: {
    findById: jest.Mock;
    findOne: jest.Mock;
  };

  beforeEach(async () => {
    categoryModel = {
      create: jest
        .fn()
        .mockImplementation(async ([doc]) => [
          { ...doc, _id: new Types.ObjectId() },
        ]),
      find: jest.fn().mockReturnValue(makeQuery([])),
      countDocuments: jest.fn().mockReturnValue(makeQuery(0)),
      findById: jest.fn().mockReturnValue(makeQuery(null)),
      findOne: jest.fn().mockReturnValue(makeQuery(null)),
      findByIdAndUpdate: jest.fn().mockReturnValue(makeQuery(null)),
      findByIdAndDelete: jest.fn().mockReturnValue(makeQuery(null)),
    };
    productModel = {
      countDocuments: jest.fn().mockReturnValue(makeQuery(0)),
    };
    userModel = {
      findById: jest.fn().mockReturnValue(makeQuery(null)),
      findOne: jest.fn().mockReturnValue(makeQuery(null)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategoriesService,
        { provide: getModelToken(Category.name), useValue: categoryModel },
        { provide: getModelToken(Product.name), useValue: productModel },
        { provide: getModelToken(User.name), useValue: userModel },
      ],
    }).compile();

    service = module.get<CategoriesService>(CategoriesService);
  });

  it('creates a root category delegating slug to schema hook', async () => {
    const actorId = new Types.ObjectId();
    userModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: actorId, id: 'USER_0001' }),
    );

    const created = await service.create(
      { name: 'Security Systems', order: 1 },
      'USER_0001',
    );

    expect(categoryModel.create).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          id: expect.stringMatching(/^CAT-/),
          name: 'Security Systems',
          parentId: null,
          order: 1,
          status: StatusEnum.ACTIVE,
          createdBy: actorId,
        }),
      ],
      undefined,
    );
    expect(created.slug).toBeUndefined();
  });

  it('creates a child category linked to a resolved parent', async () => {
    const parent = makeCategoryDoc({ name: 'Hardware', slug: 'hardware' });
    categoryModel.findOne.mockReturnValueOnce(makeQuery(parent));

    await service.create({
      name: 'CCTV Cameras',
      parentId: 'hardware',
    });

    expect(categoryModel.create).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          name: 'CCTV Cameras',
          parentId: parent._id,
          status: StatusEnum.ACTIVE,
        }),
      ],
      undefined,
    );
  });

  it('throws ConflictException on duplicate slug database error', async () => {
    categoryModel.create.mockRejectedValueOnce({
      code: 11000,
      keyPattern: { slug: 1 },
    });

    await expect(service.create({ name: 'Hardware' })).rejects.toThrow(
      ConflictException,
    );
  });

  it('filters root categories when parentId is "root"', async () => {
    categoryModel.find.mockReturnValueOnce(makeQuery([makeCategoryDoc()]));
    categoryModel.countDocuments.mockReturnValueOnce(makeQuery(1));

    await service.findAll({ parentId: 'root' }, { activeOnly: true });

    expect(categoryModel.find).toHaveBeenCalledWith({
      status: StatusEnum.ACTIVE,
      parentId: null,
    });
  });

  it('builds a nested multi-level parent-child category tree', async () => {
    const rootId = new Types.ObjectId();
    const childId = new Types.ObjectId();
    const grandChildId = new Types.ObjectId();

    categoryModel.find.mockReturnValueOnce(
      makeQuery([
        { _id: rootId, id: 'CAT-1', name: 'Hardware', slug: 'hardware', parentId: null },
        { _id: childId, id: 'CAT-2', name: 'Surveillance', slug: 'surveillance', parentId: rootId },
        { _id: grandChildId, id: 'CAT-3', name: 'IP Cameras', slug: 'ip-cameras', parentId: childId },
      ]),
    );

    const tree = await service.findTree({ activeOnly: true });

    expect(tree).toHaveLength(1);
    expect(tree[0].name).toBe('Hardware');
    expect(tree[0].children).toHaveLength(1);
    expect(tree[0].children[0].name).toBe('Surveillance');
    expect(tree[0].children[0].children).toHaveLength(1);
    expect(tree[0].children[0].children[0].name).toBe('IP Cameras');
  });

  it('prevents setting a category as its own parent', async () => {
    const cat = makeCategoryDoc();
    categoryModel.findById
      .mockReturnValueOnce(makeQuery(cat))
      .mockReturnValueOnce(makeQuery(cat));

    await expect(
      service.update(cat._id.toString(), { parentId: cat._id.toString() }),
    ).rejects.toThrow(BadRequestException);
  });

  it('prevents circular parent-child moves into a descendant', async () => {
    const root = makeCategoryDoc({ name: 'Root', slug: 'root', parentId: null });
    const child = makeCategoryDoc({ name: 'Child', slug: 'child', parentId: root._id });

    categoryModel.findById
      .mockReturnValueOnce(makeQuery(root))
      .mockReturnValueOnce(makeQuery(child))
      .mockReturnValueOnce(makeQuery({ parentId: root._id }));

    await expect(
      service.update(root._id.toString(), { parentId: child._id.toString() }),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks deleting a category with child categories', async () => {
    const root = makeCategoryDoc();
    categoryModel.findById.mockReturnValueOnce(makeQuery(root));
    categoryModel.countDocuments.mockReturnValueOnce(makeQuery(2));
    productModel.countDocuments.mockReturnValueOnce(makeQuery(0));

    await expect(service.remove(root._id.toString())).rejects.toThrow(
      ConflictException,
    );
  });

  it('blocks deleting a category still assigned to products', async () => {
    const cat = makeCategoryDoc();
    categoryModel.findById.mockReturnValueOnce(makeQuery(cat));
    categoryModel.countDocuments.mockReturnValueOnce(makeQuery(0));
    productModel.countDocuments.mockReturnValueOnce(makeQuery(3));

    await expect(service.remove(cat._id.toString())).rejects.toThrow(
      ConflictException,
    );
  });

  it('deletes a leaf category with no products', async () => {
    const leaf = makeCategoryDoc();
    categoryModel.findById.mockReturnValueOnce(makeQuery(leaf));
    categoryModel.countDocuments.mockReturnValueOnce(makeQuery(0));
    productModel.countDocuments.mockReturnValueOnce(makeQuery(0));
    categoryModel.findByIdAndDelete.mockReturnValueOnce(makeQuery(leaf));

    const result = await service.remove(leaf._id.toString());
    expect(result).toEqual({ deleted: true, id: leaf.id });
  });

  it('throws NotFoundException for inactive category when activeOnly is true', async () => {
    const inactive = makeCategoryDoc({ status: StatusEnum.INACTIVE });
    categoryModel.findOne.mockReturnValueOnce(makeQuery(inactive));

    await expect(
      service.findOne('hardware', undefined, { activeOnly: true }),
    ).rejects.toThrow(NotFoundException);
  });
});
