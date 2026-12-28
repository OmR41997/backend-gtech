import { NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { User } from '@module/users/schemas/user.schema';
import { Testimonial } from './schemas/testimonial.schema';
import { TestimonialsService } from './testimonials.service';

const makeQuery = <T>(value: T) => ({
  exec: jest.fn().mockResolvedValue(value),
  sort: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  lean: jest.fn().mockReturnThis(),
});

describe('TestimonialsService', () => {
  let service: TestimonialsService;
  let testimonialModel: {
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
    testimonialModel = {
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
        TestimonialsService,
        { provide: getModelToken(Testimonial.name), useValue: testimonialModel },
        { provide: getModelToken(User.name), useValue: userModel },
      ],
    }).compile();

    service = module.get<TestimonialsService>(TestimonialsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates a testimonial with createdBy and public id', async () => {
    const actorId = new Types.ObjectId();
    userModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: actorId, id: 'USER_0001' }),
    );

    const result = await service.create(
      {
        name: 'Amit Verma',
        company: 'Tech Corp',
        message: 'Great service!',
        rating: 5,
      },
      'USER_0001',
    );

    expect(result.id).toMatch(/^TST-/);
    expect(result.createdBy).toEqual(actorId);
    expect(testimonialModel.create).toHaveBeenCalledTimes(1);
  });

  it('lists testimonials with pagination meta and rating filter', async () => {
    const doc = { id: 'TST-1', name: 'Amit', rating: 5 };
    testimonialModel.find.mockReturnValueOnce(makeQuery([doc]));
    testimonialModel.countDocuments.mockReturnValueOnce(makeQuery(1));

    const result = await service.findAll({
      page: 1,
      limit: 10,
      rating: 5,
      search: 'amit',
    });

    expect(result.data).toEqual([doc]);
    expect(result.meta.total).toBe(1);
    expect(testimonialModel.find).toHaveBeenCalledWith(
      expect.objectContaining({ rating: 5 }),
    );
  });

  it('throws NotFoundException when testimonial is missing', async () => {
    await expect(service.findOne('TST-MISSING')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('updates changed fields on a testimonial', async () => {
    const testimonialId = new Types.ObjectId();
    const actorId = new Types.ObjectId();
    const existing = {
      _id: testimonialId,
      id: 'TST-1',
      name: 'Amit',
      rating: 4,
      toObject: () => ({ _id: testimonialId, id: 'TST-1', name: 'Amit', rating: 4 }),
    };

    testimonialModel.findOne.mockReturnValueOnce(makeQuery(existing));
    userModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: actorId, id: 'USER_0001' }),
    );
    testimonialModel.findByIdAndUpdate.mockReturnValueOnce(
      makeQuery({ ...existing, rating: 5, updatedBy: actorId }),
    );

    const result = await service.update('TST-1', { rating: 5 }, 'USER_0001');
    expect(result.rating).toBe(5);
  });

  it('deletes a testimonial', async () => {
    const testimonialId = new Types.ObjectId();
    testimonialModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: testimonialId, id: 'TST-1' }),
    );
    testimonialModel.findByIdAndDelete.mockReturnValueOnce(
      makeQuery({ _id: testimonialId, id: 'TST-1' }),
    );

    const result = await service.remove('TST-1');
    expect(result).toEqual({ deleted: true, id: 'TST-1' });
  });
});
