import { Test, TestingModule } from '@nestjs/testing';
import { JwtAuthGuard } from '@module/auth/guards/jwt-auth.guard';
import { PermissionService } from '@module/roles/permission/permission.service';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';

describe('OrganizationsController', () => {
  let controller: OrganizationsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrganizationsController],
      providers: [
        { provide: OrganizationsService, useValue: {} },
        { provide: PermissionService, useValue: { resolveAccess: jest.fn() } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<OrganizationsController>(OrganizationsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('exposes only read-only handlers (findAll, findOne)', () => {
    expect(typeof controller.findAll).toBe('function');
    expect(typeof controller.findOne).toBe('function');
    expect((controller as unknown as Record<string, unknown>).create).toBeUndefined();
    expect((controller as unknown as Record<string, unknown>).update).toBeUndefined();
    expect((controller as unknown as Record<string, unknown>).remove).toBeUndefined();
  });
});
