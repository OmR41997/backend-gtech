import { StatusEnum } from '@common/enums/status.enum';
import { User } from '@module/users/schemas/user.schema';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { ClientsService } from './clients.service';
import { ClientSortByEnum } from './enums/client-sort.enum';
import { Client } from './schemas/client.schema';

const makeQuery = <T>(value: T) => ({
  exec: jest.fn().mockResolvedValue(value),
  sort: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  lean: jest.fn().mockReturnThis(),
});

const makeClientDoc = (overrides: Record<string, unknown> = {}) => {
  const data = {
    _id: new Types.ObjectId(),
    id: 'CLT-TEST-1',
    name: 'Acme Corporation',
    slug: 'acme-corporation',
    logo: 'https://cdn.example.com/clients/acme-logo.png',
    website: 'https://www.acme.com',
    industry: 'IT',
    description: 'Enterprise technology provider.',
    contactPerson: 'Rahul Sharma',
    email: 'contact@acme.com',
    phone: '+919329872778',
    country: 'India',
    status: StatusEnum.ACTIVE,
    ...overrides,
  };
  return {
    ...data,
    toObject: () => ({ ...data }),
  };
};

describe('ClientsService', () => {
  let service: ClientsService;
  let clientModel: {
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
    clientModel = {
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
    userModel = {
      findById: jest.fn().mockReturnValue(makeQuery(null)),
      findOne: jest.fn().mockReturnValue(makeQuery(null)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ClientsService,
        { provide: getModelToken(Client.name), useValue: clientModel },
        { provide: getModelToken(User.name), useValue: userModel },
      ],
    }).compile();

    service = module.get<ClientsService>(ClientsService);
  });

  it('creates a client delegating slug generation to schema hook and persisting all fields', async () => {
    const actorId = new Types.ObjectId();
    userModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: actorId, id: 'USER_0001' }),
    );

    const result = await service.create(
      {
        name: 'Acme Corp Pvt. Ltd.',
        logo: 'https://cdn.example.com/clients/acme-logo.png',
        website: 'https://www.acme.com',
        industry: 'IT',
        description: 'Enterprise technology provider.',
        contactPerson: 'Rahul Sharma',
        email: 'contact@acme.com',
        phone: '+919329872778',
        country: 'India',
      },
      'USER_0001',
    );

    expect(clientModel.create).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          id: expect.stringMatching(/^CLT-/),
          name: 'Acme Corp Pvt. Ltd.',
          logo: 'https://cdn.example.com/clients/acme-logo.png',
          website: 'https://www.acme.com',
          industry: 'IT',
          description: 'Enterprise technology provider.',
          contactPerson: 'Rahul Sharma',
          email: 'contact@acme.com',
          phone: '+919329872778',
          country: 'India',
          status: StatusEnum.ACTIVE,
          createdBy: actorId,
        }),
      ],
      undefined,
    );
    expect(result.slug).toBeUndefined();
  });

  it('defaults optional fields to null when creating a minimal client', async () => {
    await service.create({ name: 'Minimal Client' });

    expect(clientModel.create).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          name: 'Minimal Client',
          logo: null,
          website: null,
          industry: null,
          description: null,
          contactPerson: null,
          email: null,
          phone: null,
          country: null,
          status: StatusEnum.ACTIVE,
        }),
      ],
      undefined,
    );
  });

  it('translates duplicate slug database error into ConflictException on create', async () => {
    clientModel.create.mockRejectedValueOnce({
      code: 11000,
      keyPattern: { slug: 1 },
    });

    await expect(
      service.create({ name: 'Acme Corporation' }),
    ).rejects.toThrow(ConflictException);
  });

  it('filters active clients by industry, country, and search', async () => {
    const query = makeQuery([makeClientDoc()]);
    clientModel.find.mockReturnValueOnce(query);
    clientModel.countDocuments.mockReturnValueOnce(makeQuery(1));

    const result = await service.findAll(
      {
        industry: 'IT',
        country: 'India',
        search: 'acme',
        sortBy: ClientSortByEnum.NAME,
      },
      { activeOnly: true },
    );

    expect(clientModel.find).toHaveBeenCalledWith(
      expect.objectContaining({
        status: StatusEnum.ACTIVE,
        industry: expect.any(RegExp),
        country: expect.any(RegExp),
        $or: expect.any(Array),
      }),
    );
    expect(result.meta.total).toBe(1);
    expect(result.data).toHaveLength(1);
  });

  it('finds a client by ObjectId, public ID, or slug', async () => {
    const doc = makeClientDoc();
    clientModel.findById.mockReturnValueOnce(makeQuery(doc));
    const byObjectId = await service.findOne(doc._id.toString());
    expect(byObjectId.id).toBe('CLT-TEST-1');

    clientModel.findOne.mockReturnValueOnce(makeQuery(doc));
    const bySlug = await service.findOne('Acme-Corporation');
    expect(clientModel.findOne).toHaveBeenCalledWith(
      { $or: [{ id: 'Acme-Corporation' }, { slug: 'acme-corporation' }] },
      null,
      undefined,
    );
    expect(bySlug.slug).toBe('acme-corporation');
  });

  it('throws NotFoundException for inactive client when activeOnly is true', async () => {
    clientModel.findOne.mockReturnValueOnce(
      makeQuery(makeClientDoc({ status: StatusEnum.INACTIVE })),
    );

    await expect(
      service.findOne('acme-corporation', undefined, { activeOnly: true }),
    ).rejects.toThrow(NotFoundException);
  });

  it('delegates slug update to schema hook when name changes', async () => {
    const existing = makeClientDoc();
    const updatedDoc = makeClientDoc({
      name: 'Acme Global',
      slug: 'acme-global',
    });
    clientModel.findOne.mockReturnValueOnce(makeQuery(existing));
    clientModel.findByIdAndUpdate.mockReturnValueOnce(makeQuery(updatedDoc));

    const result = await service.update('acme-corporation', {
      name: 'Acme Global',
    });

    expect(clientModel.findByIdAndUpdate).toHaveBeenCalledWith(
      existing._id,
      { $set: { name: 'Acme Global' } },
      expect.objectContaining({ returnDocument: 'after', runValidators: true }),
    );
    expect(result.slug).toBe('acme-global');
  });

  it('translates duplicate slug database error into ConflictException on update', async () => {
    const existing = makeClientDoc();
    clientModel.findOne.mockReturnValueOnce(makeQuery(existing));
    clientModel.findByIdAndUpdate.mockReturnValueOnce({
      exec: jest.fn().mockRejectedValueOnce({
        code: 11000,
        keyPattern: { slug: 1 },
      }),
    });

    await expect(
      service.update('acme-corporation', { name: 'Taken' }),
    ).rejects.toThrow(ConflictException);
  });

  it('returns existing client when update has no changed fields', async () => {
    const existing = makeClientDoc();
    clientModel.findOne.mockReturnValueOnce(makeQuery(existing));

    const result = await service.update('acme-corporation', {
      name: 'Acme Corporation',
    });

    expect(clientModel.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(result.id).toBe(existing.id);
  });

  it('removes a client and returns deleted confirmation', async () => {
    const existing = makeClientDoc();
    clientModel.findOne.mockReturnValueOnce(makeQuery(existing));
    clientModel.findByIdAndDelete.mockReturnValueOnce(makeQuery(existing));

    const result = await service.remove('acme-corporation');

    expect(clientModel.findByIdAndDelete).toHaveBeenCalledWith(existing._id);
    expect(result).toEqual({ deleted: true, id: 'CLT-TEST-1' });
  });
});
