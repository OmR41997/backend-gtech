import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { User } from '@module/users/schemas/user.schema';
import { CareersService } from './careers.service';
import {
  CareerApplicationStatusEnum,
  CareerStatusEnum,
} from './enums/career.enum';
import { CareerApplication } from './schemas/career-application.schema';
import { CareerPost } from './schemas/career-post.schema';

const makeQuery = <T>(value: T) => ({
  exec: jest.fn().mockResolvedValue(value),
  populate: jest.fn().mockReturnThis(),
  sort: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  lean: jest.fn().mockReturnThis(),
});

describe('CareersService', () => {
  let service: CareersService;
  let postModel: {
    create: jest.Mock;
    find: jest.Mock;
    countDocuments: jest.Mock;
    findOne: jest.Mock;
    findByIdAndUpdate: jest.Mock;
    findByIdAndDelete: jest.Mock;
  };
  let applicationModel: {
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
    postModel = {
      create: jest.fn().mockImplementation(async ([doc]) => [
        { ...doc, _id: new Types.ObjectId() },
      ]),
      find: jest.fn().mockReturnValue(makeQuery([])),
      countDocuments: jest.fn().mockReturnValue(makeQuery(0)),
      findOne: jest.fn().mockReturnValue(makeQuery(null)),
      findByIdAndUpdate: jest.fn().mockReturnValue(makeQuery(null)),
      findByIdAndDelete: jest.fn().mockReturnValue(makeQuery(null)),
    };
    applicationModel = {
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
        CareersService,
        { provide: getModelToken(CareerPost.name), useValue: postModel },
        {
          provide: getModelToken(CareerApplication.name),
          useValue: applicationModel,
        },
        { provide: getModelToken(User.name), useValue: userModel },
      ],
    }).compile();

    service = module.get<CareersService>(CareersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates a career post with auto-generated slug and public id', async () => {
    const actorId = new Types.ObjectId();
    userModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: actorId, id: 'USER_0001' }),
    );

    const post = await service.createCareerPost(
      {
        title: 'NestJS Backend Developer',
        experience: '0 - 3 years',
        qualification: 'B.Tech / MCA',
      },
      'USER_0001',
    );

    expect(post.id).toMatch(/^CRP-/);
    expect(post.slug).toBe('nestjs-backend-developer');
    expect(post.status).toBe(CareerStatusEnum.DRAFT);
    expect(post.createdBy).toEqual(actorId);
  });

  it('rejects duplicate career post slug', async () => {
    postModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: new Types.ObjectId(), slug: 'nestjs-developer' }),
    );

    await expect(
      service.createCareerPost({
        title: 'NestJS Developer',
        slug: 'nestjs-developer',
        experience: '0 - 3 years',
        qualification: 'B.Tech / MCA',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('filters public career posts to published only', async () => {
    await service.findAllCareerPost(
      { status: CareerStatusEnum.DRAFT },
      { publishedOnly: true },
    );

    expect(postModel.find).toHaveBeenCalledWith(
      expect.objectContaining({ status: CareerStatusEnum.PUBLISHED }),
    );
  });

  it('rejects applications for non-published posts', async () => {
    const postId = new Types.ObjectId();
    postModel.findOne.mockReturnValueOnce(
      makeQuery({
        _id: postId,
        id: 'CRP-1',
        status: CareerStatusEnum.DRAFT,
      }),
    );

    await expect(
      service.createApplicationRequest({
        careerPostId: postId.toString(),
        name: 'Rahul Sharma',
        email: 'rahul@gmail.com',
        mobile: '9876543210',
        resumeUrl: 'https://example.com/resume.pdf',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects duplicate active applications for the same post and email', async () => {
    const postId = new Types.ObjectId();
    postModel.findOne.mockReturnValueOnce(
      makeQuery({
        _id: postId,
        id: 'CRP-1',
        status: CareerStatusEnum.PUBLISHED,
        lastDate: null,
      }),
    );
    applicationModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: new Types.ObjectId(), email: 'rahul@gmail.com' }),
    );

    await expect(
      service.createApplicationRequest({
        careerPostId: postId.toString(),
        name: 'Rahul Sharma',
        email: 'rahul@gmail.com',
        mobile: '9876543210',
        resumeUrl: 'https://example.com/resume.pdf',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('creates an application for a published post', async () => {
    const postId = new Types.ObjectId();
    postModel.findOne.mockReturnValueOnce(
      makeQuery({
        _id: postId,
        id: 'CRP-1',
        status: CareerStatusEnum.PUBLISHED,
        lastDate: new Date(Date.now() + 86_400_000),
      }),
    );

    const application = await service.createApplicationRequest({
      careerPostId: postId.toString(),
      name: 'Rahul Sharma',
      email: 'RAHUL@GMAIL.COM',
      mobile: '9876543210',
      resumeUrl: 'https://example.com/resume.pdf',
    });

    expect(application.id).toMatch(/^CRA-/);
    expect(application.email).toBe('rahul@gmail.com');
    expect(application.status).toBe(CareerApplicationStatusEnum.PENDING);
  });

  it('throws NotFoundException for missing career application', async () => {
    await expect(
      service.findOneCareerApplicationRequest('CRA-MISSING'),
    ).rejects.toThrow(NotFoundException);
  });

  it('deletes a career post', async () => {
    const postId = new Types.ObjectId();
    postModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: postId, id: 'CRP-1' }),
    );
    postModel.findByIdAndDelete.mockReturnValueOnce(
      makeQuery({ _id: postId, id: 'CRP-1' }),
    );

    const result = await service.deleteCareerPost('CRP-1');
    expect(result).toEqual({ deleted: true, id: 'CRP-1' });
  });

  it('deletes a career application', async () => {
    const appId = new Types.ObjectId();
    applicationModel.findOne.mockReturnValueOnce(
      makeQuery({ _id: appId, id: 'CRA-1' }),
    );
    applicationModel.findByIdAndDelete.mockReturnValueOnce(
      makeQuery({ _id: appId, id: 'CRA-1' }),
    );

    const result = await service.deleteApplicationRequest('CRA-1');
    expect(result).toEqual({ deleted: true, id: 'CRA-1' });
  });
});
