import { NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { User } from '@module/users/schemas/user.schema';
import { InquiryStatusEnum } from './enums/inquiry.enum';
import { InquiriesService } from './inquiries.service';
import { Inquiry } from './schemas/inquiry.schema';

const makeQuery = <T>(value: T) => ({
  exec: jest.fn().mockResolvedValue(value),
  sort: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  lean: jest.fn().mockReturnThis(),
});

describe('InquiriesService', () => {
  let service: InquiriesService;
  let inquiryModel: {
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
    inquiryModel = {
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
        InquiriesService,
        { provide: getModelToken(Inquiry.name), useValue: inquiryModel },
        { provide: getModelToken(User.name), useValue: userModel },
      ],
    }).compile();

    service = module.get<InquiriesService>(InquiriesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates an inquiry with pending status and public id', async () => {
    const result = await service.create({
      name: 'Rahul Sharma',
      email: 'rahul@gmail.com',
      message: 'Need info',
      address: 'Korba, CG',
    });

    expect(result.id).toMatch(/^INQ-/);
    expect(result.status).toBe(InquiryStatusEnum.PENDING);
    expect(inquiryModel.create).toHaveBeenCalledTimes(1);
  });

  it('lists inquiries with pagination meta', async () => {
    const doc = { id: 'INQ-1', name: 'Rahul' };
    inquiryModel.find.mockReturnValueOnce(makeQuery([doc]));
    inquiryModel.countDocuments.mockReturnValueOnce(makeQuery(1));

    const result = await service.findAll({
      page: 1,
      limit: 10,
      search: 'rahul',
      status: InquiryStatusEnum.PENDING,
    });

    expect(result.data).toEqual([doc]);
    expect(result.meta).toEqual({
      total: 1,
      page: 1,
      limit: 10,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    });
  });

  it('throws NotFoundException when inquiry is missing', async () => {
    await expect(service.findOne('INQ-MISSING')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('updates inquiry status and sets updatedBy', async () => {
    const inquiryId = new Types.ObjectId();
    const actorId = new Types.ObjectId();
    const existing = {
      _id: inquiryId,
      id: 'INQ-1',
      status: InquiryStatusEnum.PENDING,
      toObject: () => ({
        _id: inquiryId,
        id: 'INQ-1',
        status: InquiryStatusEnum.PENDING,
      }),
    };
    const updatedDoc = {
      ...existing,
      status: InquiryStatusEnum.RESOLVED,
      updatedBy: actorId,
    };

    inquiryModel.findOne.mockReturnValueOnce(makeQuery(existing));
    userModel.findOne.mockReturnValueOnce(makeQuery({ _id: actorId, id: 'USER_0001' }));
    inquiryModel.findByIdAndUpdate.mockReturnValueOnce(makeQuery(updatedDoc));

    const result = await service.update(
      'INQ-1',
      { status: InquiryStatusEnum.RESOLVED },
      'USER_0001',
    );

    expect(result.status).toBe(InquiryStatusEnum.RESOLVED);
    expect(inquiryModel.findByIdAndUpdate).toHaveBeenCalledWith(
      inquiryId,
      {
        $set: {
          status: InquiryStatusEnum.RESOLVED,
          updatedBy: actorId,
        },
      },
      { returnDocument: 'after', runValidators: true },
    );
  });

  it('deletes an inquiry', async () => {
    const inquiryId = new Types.ObjectId();
    inquiryModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: inquiryId, id: 'INQ-1' }),
    );
    inquiryModel.findByIdAndDelete.mockReturnValueOnce(
      makeQuery({ _id: inquiryId, id: 'INQ-1' }),
    );

    const result = await service.remove('INQ-1');
    expect(result).toEqual({ deleted: true, id: 'INQ-1' });
  });
});
