import { JwtAuthGuard } from '@module/auth/guards/jwt-auth.guard';
import { PermissionService } from '@module/roles/permission/permission.service';
import { Test, TestingModule } from '@nestjs/testing';
import { CategoriesService } from './categories.service';
import { ProductCategoryEnum } from './enums/product.enum';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

describe('ProductsController', () => {
  let controller: ProductsController;
  let productsService: {
    create: jest.Mock;
    findAll: jest.Mock;
    findOne: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
  };

  beforeEach(async () => {
    productsService = {
      create: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProductsController],
      providers: [
        { provide: ProductsService, useValue: productsService },
        {
          provide: CategoriesService,
          useValue: {
            create: jest.fn(),
            findAll: jest.fn(),
            findTree: jest.fn(),
            findOne: jest.fn(),
            update: jest.fn(),
            remove: jest.fn(),
          },
        },
        { provide: PermissionService, useValue: { resolveAccess: jest.fn() } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<ProductsController>(ProductsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('passes activeOnly when listing public products by category', async () => {
    productsService.findAll.mockResolvedValueOnce({ data: [], meta: {} });
    await controller.findAll({ category: ProductCategoryEnum.HARDWARE });
    expect(productsService.findAll).toHaveBeenCalledWith(
      { category: ProductCategoryEnum.HARDWARE },
      { activeOnly: true },
    );
  });

  it('does not restrict activeOnly on admin listing', async () => {
    productsService.findAll.mockResolvedValueOnce({ data: [], meta: {} });
    await controller.findAllAdmin({ category: ProductCategoryEnum.SOFTWARE });
    expect(productsService.findAll).toHaveBeenCalledWith({
      category: ProductCategoryEnum.SOFTWARE,
    });
  });

  it('passes activeOnly when getting a public product by id or slug', async () => {
    productsService.findOne.mockResolvedValueOnce({});
    await controller.findOne('cctv');
    expect(productsService.findOne).toHaveBeenCalledWith('cctv', undefined, {
      activeOnly: true,
    });
  });
});
