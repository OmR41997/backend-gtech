import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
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
import { CreateInquiryDto } from './dto/create-inquiry.dto';
import { QueryInquiryDto } from './dto/query-inquiry.dto';
import { UpdateInquiryDto } from './dto/update-inquiry.dto';
import { InquiryStatusEnum } from './enums/inquiry.enum';
import { InquirySortByEnum } from './enums/inquiry-sort.enum';
import { Inquiry, InquiryDocument } from './schemas/inquiry.schema';

@Injectable()
export class InquiriesService {
  constructor(
    @InjectModel(Inquiry.name)
    private readonly inquiryModel: Model<Inquiry>,
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
  ) {}

  async create(dto: CreateInquiryDto): Promise<InquiryDocument> {
    try {
      const [inquiry] = await this.inquiryModel.create([
        {
          id: generatePublicId('INQ'),
          name: dto.name,
          email: dto.email ?? null,
          phone: dto.phone ?? null,
          message: dto.message,
          address: dto.address,
          status: InquiryStatusEnum.PENDING,
        },
      ]);
      return inquiry;
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(formatDuplicateKeyMessage(error));
      }
      throw error;
    }
  }

  async findAll(
    query: QueryInquiryDto = {},
  ): Promise<{ data: Record<string, unknown>[]; meta: MetaResponse }> {
    const {
      page = 1,
      limit = 10,
      search,
      status,
      sortBy = InquirySortByEnum.CREATED_AT,
      orderBy = ORDER.DESC,
    } = query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageSize;

    const filter: Record<string, unknown> = {};
    if (status) {
      filter.status = status;
    }
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { name: regex },
        { email: regex },
        { phone: regex },
        { message: regex },
        { address: regex },
      ];
    }

    const allowedSortFields = Object.values(InquirySortByEnum);
    const safeSortBy = allowedSortFields.includes(sortBy)
      ? sortBy
      : InquirySortByEnum.CREATED_AT;
    const sortDirection = orderBy === ORDER.ASC ? 1 : -1;

    const [items, total] = await Promise.all([
      this.inquiryModel
        .find(filter)
        .sort({ [safeSortBy]: sortDirection })
        .skip(skip)
        .limit(pageSize)
        .lean()
        .exec(),
      this.inquiryModel.countDocuments(filter).exec(),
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
  ): Promise<InquiryDocument> {
    return findByIdOrPublicId(this.inquiryModel, id, 'Inquiry', session);
  }

  async update(
    id: string,
    dto: UpdateInquiryDto,
    actorUserId?: string,
  ): Promise<InquiryDocument> {
    try {
      return await runWithOptionalSession(this.inquiryModel, async (session) => {
        const inquiry = await this.findOne(id, session);
        const updates = getChangedFields<Inquiry, Inquiry>(
          inquiry.toObject(),
          dto,
        );

        if (Object.keys(updates).length === 0) {
          return inquiry;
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

        const updated = await this.inquiryModel
          .findByIdAndUpdate(
            inquiry._id,
            { $set: updates },
            {
              returnDocument: 'after',
              runValidators: true,
              ...(session ? { session } : {}),
            },
          )
          .exec();

        if (!updated) {
          throw new NotFoundException(`Inquiry with ID ${id} not found`);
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

  async remove(id: string): Promise<{ deleted: true; id: string }> {
    const inquiry = await this.findOne(id);
    await this.inquiryModel.findByIdAndDelete(inquiry._id).exec();
    return { deleted: true, id: inquiry.id };
  }
}
