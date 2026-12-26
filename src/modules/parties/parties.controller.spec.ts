import { Test, TestingModule } from '@nestjs/testing';
import { JwtAuthGuard } from '@module/auth/guards/jwt-auth.guard';
import { PermissionService } from '@module/roles/permission/permission.service';
import { PartiesController } from './parties.controller';
import { PartiesService } from './parties.service';

describe('PartiesController', () => {
  let controller: PartiesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PartiesController],
      providers: [
        { provide: PartiesService, useValue: {} },
        { provide: PermissionService, useValue: { resolveAccess: jest.fn() } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<PartiesController>(PartiesController);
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
    expect((controller as unknown as Record<string, unknown>).addAddress).toBeUndefined();
    expect((controller as unknown as Record<string, unknown>).addContact).toBeUndefined();
    expect((controller as unknown as Record<string, unknown>).addBankAccount).toBeUndefined();
    expect((controller as unknown as Record<string, unknown>).addDocument).toBeUndefined();
  });
});
