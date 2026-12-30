import { JwtAuthGuard } from '@module/auth/guards/jwt-auth.guard';
import { PermissionService } from '@module/roles/permission/permission.service';
import { Test, TestingModule } from '@nestjs/testing';
import { ClientsController } from './clients.controller';
import { ClientsService } from './clients.service';

describe('ClientsController', () => {
  let controller: ClientsController;
  let clientsService: {
    create: jest.Mock;
    findAll: jest.Mock;
    findOne: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
  };

  beforeEach(async () => {
    clientsService = {
      create: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ClientsController],
      providers: [
        { provide: ClientsService, useValue: clientsService },
        { provide: PermissionService, useValue: { resolveAccess: jest.fn() } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<ClientsController>(ClientsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('passes activeOnly when listing public clients', async () => {
    clientsService.findAll.mockResolvedValueOnce({ data: [], meta: {} });
    await controller.findAll({ industry: 'IT' });
    expect(clientsService.findAll).toHaveBeenCalledWith(
      { industry: 'IT' },
      { activeOnly: true },
    );
  });

  it('does not restrict activeOnly on admin listing', async () => {
    clientsService.findAll.mockResolvedValueOnce({ data: [], meta: {} });
    await controller.findAllAdmin({ country: 'India' });
    expect(clientsService.findAll).toHaveBeenCalledWith({ country: 'India' });
  });

  it('passes activeOnly when getting a public client by id or slug', async () => {
    clientsService.findOne.mockResolvedValueOnce({});
    await controller.findOne('acme-corporation');
    expect(clientsService.findOne).toHaveBeenCalledWith(
      'acme-corporation',
      undefined,
      { activeOnly: true },
    );
  });

  it('does not restrict activeOnly when getting a client on admin route', async () => {
    clientsService.findOne.mockResolvedValueOnce({});
    await controller.findOneAdmin('acme-corporation');
    expect(clientsService.findOne).toHaveBeenCalledWith('acme-corporation');
  });
});
