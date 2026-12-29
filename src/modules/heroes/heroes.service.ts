import { ORDER } from '@common/enums/order.enum';
import { StatusEnum } from '@common/enums/status.enum';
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
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { CreateHeroDto } from './dto/create-hero.dto';
import { QueryHeroDto } from './dto/query-hero.dto';
import { UpdateHeroDto } from './dto/update-hero.dto';
import { HeroSortByEnum, HeroTextAlignmentEnum } from './enums/hero.enum';
import { Hero, HeroDocument } from './schemas/hero.schema';

@Injectable()
export class HeroesService {
  constructor(
    @InjectModel(Hero.name)
    private readonly heroModel: Model<Hero>,
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
  ) {}

  async create(
    dto: CreateHeroDto,
    actorUserId?: string,
  ): Promise<HeroDocument> {
    try {
      return await runWithOptionalSession(this.heroModel, async (session) => {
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

        const [hero] = await this.heroModel.create(
          [
            {
              id: generatePublicId('HRO'),
              category: dto.category ?? null,
              title: dto.title,
              subtitle: dto.subtitle,
              imageUrl: dto.imageUrl,
              imageAlt: dto.imageAlt ?? null,
              ctaLabel: dto.ctaLabel ?? null,
              ctaHref: dto.ctaHref ?? null,
              textAlignment: dto.textAlignment ?? HeroTextAlignmentEnum.LEFT,
              order: dto.order ?? 0,
              status: dto.status ?? StatusEnum.ACTIVE,
              ...(createdBy ? { createdBy } : {}),
            },
          ],
          options,
        );
        return hero;
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(formatDuplicateKeyMessage(error));
      }
      throw error;
    }
  }

  async findAll(
    query: QueryHeroDto = {},
    options?: { activeOnly?: boolean },
  ): Promise<{ data: Record<string, unknown>[]; meta: MetaResponse }> {
    const {
      page = 1,
      limit = 10,
      search,
      status,
      sortBy = HeroSortByEnum.ORDER,
      orderBy = ORDER.ASC,
    } = query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageSize;

    const filter: Record<string, unknown> = {};
    if (options?.activeOnly) {
      filter.status = StatusEnum.ACTIVE;
    } else if (status) {
      filter.status = status;
    }
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { category: regex },
        { title: regex },
        { subtitle: regex },
      ];
    }

    const allowedSortFields = Object.values(HeroSortByEnum);
    const safeSortBy = allowedSortFields.includes(sortBy)
      ? sortBy
      : HeroSortByEnum.ORDER;
    const sortDirection = orderBy === ORDER.DESC ? -1 : 1;
    const sortSpec: Record<string, 1 | -1> = {
      [safeSortBy]: sortDirection,
      createdAt: -1,
    };

    const [items, total] = await Promise.all([
      this.heroModel
        .find(filter)
        .sort(sortSpec)
        .skip(skip)
        .limit(pageSize)
        .lean()
        .exec(),
      this.heroModel.countDocuments(filter).exec(),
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
    options?: { activeOnly?: boolean },
  ): Promise<HeroDocument> {
    const hero = await findByIdOrPublicId(
      this.heroModel,
      id,
      'Hero',
      session,
    );
    if (options?.activeOnly && hero.status !== StatusEnum.ACTIVE) {
      throw new NotFoundException(`Hero slide with ID ${id} not found.`);
    }
    return hero;
  }

  async update(
    id: string,
    dto: UpdateHeroDto,
    actorUserId?: string,
  ): Promise<HeroDocument> {
    try {
      return await runWithOptionalSession(this.heroModel, async (session) => {
        const hero = await this.findOne(id, session);
        let updatedBy: Types.ObjectId | undefined;
        if (actorUserId) {
          const actor = await findByIdOrPublicId(
            this.userModel,
            actorUserId,
            'User',
            session,
          );
          updatedBy = actor._id;
        }

        const updates = getChangedFields<Hero, Hero>(hero.toObject(), {
          ...dto,
          ...(updatedBy ? { updatedBy } : {}),
        });
        if (Object.keys(updates).length === 0) {
          return hero;
        }

        const updated = await this.heroModel
          .findByIdAndUpdate(
            hero._id,
            { $set: updates },
            {
              returnDocument: 'after',
              runValidators: true,
              ...(session ? { session } : {}),
            },
          )
          .exec();
        if (!updated) {
          throw new NotFoundException(`Hero slide with ID ${id} not found.`);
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
    const hero = await this.findOne(id);
    await this.heroModel.findByIdAndDelete(hero._id).exec();
    return { deleted: true, id: hero.id };
  }
}
