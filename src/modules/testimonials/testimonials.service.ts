import {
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
import { escapeRegex } from '@common/utils/trim.util';
import {
  formatDuplicateKeyMessage,
  isDuplicateKeyError,
} from '@common/utils/uniqueness.util';
import { User } from '@module/users/schemas/user.schema';
import { CreateTestimonialDto } from './dto/create-testimonial.dto';
import { QueryTestimonialDto } from './dto/query-testimonial.dto';
import { UpdateTestimonialDto } from './dto/update-testimonial.dto';
import { TestimonialSortByEnum } from './enums/testimonial-sort.enum';
import {
  Testimonial,
  TestimonialDocument,
} from './schemas/testimonial.schema';

@Injectable()
export class TestimonialsService {
  constructor(
    @InjectModel(Testimonial.name)
    private readonly testimonialModel: Model<Testimonial>,
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
  ) {}

  async create(
    dto: CreateTestimonialDto,
    actorUserId?: string,
  ): Promise<TestimonialDocument> {
    try {
      return await runWithOptionalSession(
        this.testimonialModel,
        async (session) => {
          const options = session ? { session } : undefined;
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

          const [testimonial] = await this.testimonialModel.create(
            [
              {
                id: generatePublicId('TST'),
                name: dto.name,
                company: dto.company ?? null,
                message: dto.message,
                imageUrl: dto.imageUrl ?? null,
                rating: dto.rating ?? null,
                ...(createdBy ? { createdBy } : {}),
              },
            ],
            options,
          );
          return testimonial;
        },
      );
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(formatDuplicateKeyMessage(error));
      }
      throw error;
    }
  }

  async findAll(
    query: QueryTestimonialDto = {},
  ): Promise<{ data: Record<string, unknown>[]; meta: MetaResponse }> {
    const {
      page = 1,
      limit = 10,
      search,
      rating,
      sortBy = TestimonialSortByEnum.CREATED_AT,
      orderBy = ORDER.DESC,
    } = query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageSize;

    const filter: Record<string, unknown> = {};
    if (rating !== undefined) {
      filter.rating = rating;
    }
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: regex }, { company: regex }, { message: regex }];
    }

    const allowedSortFields = Object.values(TestimonialSortByEnum);
    const safeSortBy = allowedSortFields.includes(sortBy)
      ? sortBy
      : TestimonialSortByEnum.CREATED_AT;
    const sortDirection = orderBy === ORDER.ASC ? 1 : -1;

    const [items, total] = await Promise.all([
      this.testimonialModel
        .find(filter)
        .sort({ [safeSortBy]: sortDirection })
        .skip(skip)
        .limit(pageSize)
        .lean()
        .exec(),
      this.testimonialModel.countDocuments(filter).exec(),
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

  async findOne(
    id: string,
    session?: ClientSession,
  ): Promise<TestimonialDocument> {
    return findByIdOrPublicId(
      this.testimonialModel,
      id,
      'Testimonial',
      session,
    );
  }

  async update(
    id: string,
    dto: UpdateTestimonialDto,
    actorUserId?: string,
  ): Promise<TestimonialDocument> {
    try {
      return await runWithOptionalSession(
        this.testimonialModel,
        async (session) => {
          const testimonial = await this.findOne(id, session);
          const updates = getChangedFields<Testimonial, Testimonial>(
            testimonial.toObject(),
            dto,
          );

          if (Object.keys(updates).length === 0) {
            return testimonial;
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

          const updated = await this.testimonialModel
            .findByIdAndUpdate(
              testimonial._id,
              { $set: updates },
              {
                returnDocument: 'after',
                runValidators: true,
                ...(session ? { session } : {}),
              },
            )
            .exec();

          if (!updated) {
            throw new NotFoundException(`Testimonial with ID ${id} not found`);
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

  async remove(id: string): Promise<{ deleted: true; id: string }> {
    const testimonial = await this.findOne(id);
    await this.testimonialModel.findByIdAndDelete(testimonial._id).exec();
    return { deleted: true, id: testimonial.id };
  }
}
