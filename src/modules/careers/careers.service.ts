import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { ORDER } from '@common/enums/order.enum';
import { MetaResponse } from '@common/interfaces/response-format.interface';
import { findByIdOrPublicId } from '@common/utils/mongo-lookup.util';
import { runWithOptionalSession } from '@common/utils/mongo-session.util';
import { getChangedFields } from '@common/utils/mongo-update.util';
import { generatePublicId } from '@common/utils/public-id';
import { escapeRegex, slugify } from '@common/utils/trim.util';
import {
  formatDuplicateKeyMessage,
  isDuplicateKeyError,
} from '@common/utils/uniqueness.util';
import { User } from '@module/users/schemas/user.schema';
import { CreateCareerApplicationDto } from './dto/create-career-application.dto';
import { CreateCareerPostDto } from './dto/create-post.dto';
import { QueryCareerApplicationDto } from './dto/query-career-application.dto';
import { QueryCareerPostDto } from './dto/query-career-post.dto';
import { UpdateCareerApplicationDto } from './dto/update-career-application.dto';
import { UpdateCareerPostDto } from './dto/update-career-post.dto';
import {
  CareerApplicationStatusEnum,
  CareerStatusEnum,
} from './enums/career.enum';
import {
  CareerApplicationSortByEnum,
  CareerPostSortByEnum,
} from './enums/career-sort.enum';
import {
  CareerApplication,
  CareerApplicationDocument,
} from './schemas/career-application.schema';
import { CareerPost, CareerPostDocument } from './schemas/career-post.schema';

@Injectable()
export class CareersService {
  constructor(
    @InjectModel(CareerPost.name)
    private readonly postModel: Model<CareerPost>,
    @InjectModel(CareerApplication.name)
    private readonly applicationModel: Model<CareerApplication>,
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
  ) {}

  async createCareerPost(
    dto: CreateCareerPostDto,
    actorUserId?: string,
  ): Promise<CareerPostDocument> {
    const slug = slugify(dto.slug ?? dto.title);

    try {
      return await runWithOptionalSession(this.postModel, async (session) => {
        const options = session ? { session } : undefined;
        const existing = await this.postModel
          .findOne({ slug }, null, options)
          .exec();
        if (existing) {
          throw new ConflictException(
            `A career post with slug ${slug} already exists.`,
          );
        }

        let createdBy: Types.ObjectId | undefined;
        if (actorUserId) {
          const actor = await findByIdOrPublicId(
            this.userModel,
            actorUserId,
            'User',
            session,
          );
          createdBy = actor._id;
        }

        const [post] = await this.postModel.create(
          [
            {
              id: generatePublicId('CRP'),
              title: dto.title,
              slug,
              employmentType: dto.employmentType ?? null,
              experience: dto.experience,
              qualification: dto.qualification,
              location: dto.location ?? null,
              salary: dto.salary ?? null,
              description: dto.description ?? null,
              requirements: dto.requirements ?? [],
              responsibilities: dto.responsibilities ?? [],
              lastDate: dto.lastDate ?? null,
              status: dto.status ?? CareerStatusEnum.DRAFT,
              ...(createdBy ? { createdBy } : {}),
            },
          ],
          options,
        );
        return post;
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          formatDuplicateKeyMessage(
            error,
            `A career post with slug ${slug} already exists.`,
          ),
        );
      }
      throw error;
    }
  }

  async findAllCareerPost(
    query: QueryCareerPostDto = {},
    options?: { publishedOnly?: boolean },
  ): Promise<{ data: Record<string, unknown>[]; meta: MetaResponse }> {
    const {
      page = 1,
      limit = 10,
      search,
      status,
      employmentType,
      location,
      sortBy = CareerPostSortByEnum.CREATED_AT,
      orderBy = ORDER.DESC,
    } = query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageSize;

    const filter: Record<string, unknown> = {};
    if (options?.publishedOnly) {
      filter.status = CareerStatusEnum.PUBLISHED;
    } else if (status) {
      filter.status = status;
    }
    if (employmentType) {
      filter.employmentType = employmentType;
    }
    if (location) {
      filter.location = new RegExp(escapeRegex(location), 'i');
    }
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { title: regex },
        { slug: regex },
        { location: regex },
        { qualification: regex },
        { description: regex },
      ];
    }

    const allowedSortFields = Object.values(CareerPostSortByEnum);
    const safeSortBy = allowedSortFields.includes(sortBy)
      ? sortBy
      : CareerPostSortByEnum.CREATED_AT;
    const sortDirection = orderBy === ORDER.ASC ? 1 : -1;

    const [items, total] = await Promise.all([
      this.postModel
        .find(filter)
        .sort({ [safeSortBy]: sortDirection })
        .skip(skip)
        .limit(pageSize)
        .lean()
        .exec(),
      this.postModel.countDocuments(filter).exec(),
    ]);

    const totalPages = Math.ceil(total / pageSize);
    return {
      data: items as unknown as Record<string, unknown>[],
      meta: {
        total,
        page: currentPage,
        limit: pageSize,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPrevPage: currentPage > 1,
      },
    };
  }

  async findOneCareerPost(
    id: string,
    session?: ClientSession,
    options?: { publishedOnly?: boolean },
  ): Promise<CareerPostDocument> {
    const queryOptions = session ? { session } : undefined;
    const lookup: Record<string, unknown> = Types.ObjectId.isValid(id)
      ? { _id: new Types.ObjectId(id) }
      : { $or: [{ id }, { slug: id.toLowerCase() }] };

    if (options?.publishedOnly) {
      lookup.status = CareerStatusEnum.PUBLISHED;
    }

    const post = await this.postModel.findOne(lookup, null, queryOptions).exec();
    if (!post) {
      throw new NotFoundException(`Career post with ID ${id} not found`);
    }
    return post;
  }

  async updateCareerPost(
    id: string,
    dto: UpdateCareerPostDto,
    actorUserId?: string,
  ): Promise<CareerPostDocument> {
    try {
      return await runWithOptionalSession(this.postModel, async (session) => {
        const options = session ? { session } : undefined;
        const post = await this.findOneCareerPost(id, session);
        const normalizedSlug =
          dto.slug !== undefined
            ? slugify(dto.slug)
            : dto.title !== undefined
              ? slugify(dto.title)
              : undefined;
        const updates = getChangedFields<CareerPost, CareerPost>(
          post.toObject(),
          {
            ...dto,
            ...(normalizedSlug !== undefined ? { slug: normalizedSlug } : {}),
          },
        );

        if (Object.keys(updates).length === 0) {
          return post;
        }

        if (updates.slug) {
          const duplicateSlug = await this.postModel
            .findOne(
              { slug: updates.slug, _id: { $ne: post._id } },
              null,
              options,
            )
            .exec();
          if (duplicateSlug) {
            throw new ConflictException(
              `A career post with slug ${updates.slug} already exists.`,
            );
          }
        }

        if (actorUserId) {
          const actor = await findByIdOrPublicId(
            this.userModel,
            actorUserId,
            'User',
            session,
          );
          updates.updatedBy = actor._id;
        }

        const updated = await this.postModel
          .findByIdAndUpdate(
            post._id,
            { $set: updates },
            {
              returnDocument: 'after',
              runValidators: true,
              ...(session ? { session } : {}),
            },
          )
          .exec();

        if (!updated) {
          throw new NotFoundException(`Career post with ID ${id} not found`);
        }

        return updated;
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(formatDuplicateKeyMessage(error));
      }
      throw error;
    }
  }

  async deleteCareerPost(id: string): Promise<{ deleted: true; id: string }> {
    const post = await this.findOneCareerPost(id);
    await this.postModel.findByIdAndDelete(post._id).exec();
    return { deleted: true, id: post.id };
  }

  async createApplicationRequest(
    dto: CreateCareerApplicationDto,
  ): Promise<CareerApplicationDocument> {
    try {
      return await runWithOptionalSession(
        this.applicationModel,
        async (session) => {
          const options = session ? { session } : undefined;
          const post = await this.findOneCareerPost(dto.careerPostId, session);

          if (post.status !== CareerStatusEnum.PUBLISHED) {
            throw new BadRequestException(
              'Applications are only accepted for published career posts.',
            );
          }

          if (post.lastDate && post.lastDate.getTime() < Date.now()) {
            throw new BadRequestException(
              'The application deadline for this career post has passed.',
            );
          }

          const existing = await this.applicationModel
            .findOne(
              {
                careerPostId: post._id,
                email: dto.email.toLowerCase(),
                status: { $ne: CareerApplicationStatusEnum.WITHDRAWN },
              },
              null,
              options,
            )
            .exec();
          if (existing) {
            throw new ConflictException(
              'An active application with this email already exists for this career post.',
            );
          }

          const [application] = await this.applicationModel.create(
            [
              {
                id: generatePublicId('CRA'),
                careerPostId: post._id,
                name: dto.name,
                email: dto.email.toLowerCase(),
                mobile: dto.mobile,
                experience: dto.experience ?? null,
                currentCompany: dto.currentCompany ?? null,
                currentDesignation: dto.currentDesignation ?? null,
                expectedSalary: dto.expectedSalary ?? null,
                noticePeriod: dto.noticePeriod ?? null,
                resumeUrl: dto.resumeUrl,
                coverLetter: dto.coverLetter ?? null,
                status: CareerApplicationStatusEnum.PENDING,
              },
            ],
            options,
          );
          return application;
        },
      );
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(formatDuplicateKeyMessage(error));
      }
      throw error;
    }
  }

  async findAllApplicationRequest(
    query: QueryCareerApplicationDto = {},
  ): Promise<{ data: Record<string, unknown>[]; meta: MetaResponse }> {
    const {
      page = 1,
      limit = 10,
      search,
      careerPostId,
      status,
      sortBy = CareerApplicationSortByEnum.CREATED_AT,
      orderBy = ORDER.DESC,
    } = query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageSize;

    const filter: Record<string, unknown> = {};
    if (careerPostId) {
      filter.careerPostId = new Types.ObjectId(careerPostId);
    }
    if (status) {
      filter.status = status;
    }
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { name: regex },
        { email: regex },
        { mobile: regex },
        { currentCompany: regex },
        { currentDesignation: regex },
      ];
    }

    const allowedSortFields = Object.values(CareerApplicationSortByEnum);
    const safeSortBy = allowedSortFields.includes(sortBy)
      ? sortBy
      : CareerApplicationSortByEnum.CREATED_AT;
    const sortDirection = orderBy === ORDER.ASC ? 1 : -1;

    const [items, total] = await Promise.all([
      this.applicationModel
        .find(filter)
        .populate('careerPostId', 'id title slug employmentType status')
        .sort({ [safeSortBy]: sortDirection })
        .skip(skip)
        .limit(pageSize)
        .lean()
        .exec(),
      this.applicationModel.countDocuments(filter).exec(),
    ]);

    const totalPages = Math.ceil(total / pageSize);
    return {
      data: items as unknown as Record<string, unknown>[],
      meta: {
        total,
        page: currentPage,
        limit: pageSize,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPrevPage: currentPage > 1,
      },
    };
  }

  async findOneCareerApplicationRequest(
    id: string,
    session?: ClientSession,
  ): Promise<CareerApplicationDocument> {
    const options = session ? { session } : undefined;
    const application = Types.ObjectId.isValid(id)
      ? await this.applicationModel
          .findById(id, null, options)
          .populate('careerPostId', 'id title slug employmentType status')
          .exec()
      : await this.applicationModel
          .findOne({ id }, null, options)
          .populate('careerPostId', 'id title slug employmentType status')
          .exec();

    if (!application) {
      throw new NotFoundException(`Career application with ID ${id} not found`);
    }
    return application;
  }

  async updateApplicationRequest(
    id: string,
    dto: UpdateCareerApplicationDto,
    actorUserId?: string,
  ): Promise<CareerApplicationDocument> {
    try {
      return await runWithOptionalSession(
        this.applicationModel,
        async (session) => {
          const application = await findByIdOrPublicId(
            this.applicationModel,
            id,
            'Career application',
            session,
          );

          const payload: Record<string, unknown> = { ...dto };
          if (dto.careerPostId !== undefined) {
            const post = await this.findOneCareerPost(
              dto.careerPostId,
              session,
            );
            payload.careerPostId = post._id;
          }

          const updates = getChangedFields<
            CareerApplication,
            CareerApplication
          >(
            application.toObject(),
            payload as Partial<CareerApplication>,
          );

          if (Object.keys(updates).length === 0) {
            return this.findOneCareerApplicationRequest(id, session);
          }

          if (actorUserId) {
            const actor = await findByIdOrPublicId(
              this.userModel,
              actorUserId,
              'User',
              session,
            );
            updates.updatedBy = actor._id;
          }

          const updated = await this.applicationModel
            .findByIdAndUpdate(
              application._id,
              { $set: updates },
              {
                returnDocument: 'after',
                runValidators: true,
                ...(session ? { session } : {}),
              },
            )
            .populate('careerPostId', 'id title slug employmentType status')
            .exec();

          if (!updated) {
            throw new NotFoundException(
              `Career application with ID ${id} not found`,
            );
          }

          return updated;
        },
      );
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(formatDuplicateKeyMessage(error));
      }
      throw error;
    }
  }

  async deleteApplicationRequest(
    id: string,
  ): Promise<{ deleted: true; id: string }> {
    const application = await findByIdOrPublicId(
      this.applicationModel,
      id,
      'Career application',
    );
    await this.applicationModel.findByIdAndDelete(application._id).exec();
    return { deleted: true, id: application.id };
  }
}
