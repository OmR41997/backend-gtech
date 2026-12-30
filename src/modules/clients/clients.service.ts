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
import { CreateClientDto } from './dto/create-client.dto';
import { QueryClientDto } from './dto/query-client.dto';
import { UpdateClientDto } from './dto/update-client.dto';
import { ClientSortByEnum } from './enums/client-sort.enum';
import { Client, ClientDocument } from './schemas/client.schema';

@Injectable()
export class ClientsService {
  constructor(
    @InjectModel(Client.name)
    private readonly clientModel: Model<Client>,
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
  ) {}

  async create(
    dto: CreateClientDto,
    actorUserId?: string,
  ): Promise<ClientDocument> {
    try {
      return await runWithOptionalSession(
        this.clientModel,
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

          const [client] = await this.clientModel.create(
            [
              {
                id: generatePublicId('CLT'),
                name: dto.name,
                logo: dto.logo ?? null,
                website: dto.website ?? null,
                industry: dto.industry ?? null,
                description: dto.description ?? null,
                contactPerson: dto.contactPerson ?? null,
                email: dto.email ?? null,
                phone: dto.phone ?? null,
                country: dto.country ?? null,
                status: StatusEnum.ACTIVE,
                ...(createdBy ? { createdBy } : {}),
              },
            ],
            options,
          );
          return client;
        },
      );
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          formatDuplicateKeyMessage(
            error,
            'A client with this slug already exists.',
          ),
        );
      }
      throw error;
    }
  }

  async findAll(
    query: QueryClientDto = {},
    options?: { activeOnly?: boolean },
  ): Promise<{ data: Record<string, unknown>[]; meta: MetaResponse }> {
    const {
      page = 1,
      limit = 10,
      search,
      industry,
      country,
      status,
      sortBy = ClientSortByEnum.CREATED_AT,
      orderBy = ORDER.DESC,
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
    if (industry) {
      filter.industry = new RegExp(`^${escapeRegex(industry)}$`, 'i');
    }
    if (country) {
      filter.country = new RegExp(`^${escapeRegex(country)}$`, 'i');
    }
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { name: regex },
        { slug: regex },
        { industry: regex },
        { description: regex },
        { contactPerson: regex },
        { email: regex },
        { phone: regex },
        { country: regex },
      ];
    }

    const allowedSortFields = Object.values(ClientSortByEnum);
    const safeSortBy = allowedSortFields.includes(sortBy)
      ? sortBy
      : ClientSortByEnum.CREATED_AT;
    const sortDirection = orderBy === ORDER.ASC ? 1 : -1;
    const sortSpec: Record<string, 1 | -1> = {
      [safeSortBy]: sortDirection,
      ...(safeSortBy !== ClientSortByEnum.CREATED_AT
        ? { createdAt: -1 }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.clientModel
        .find(filter)
        .sort(sortSpec)
        .skip(skip)
        .limit(pageSize)
        .lean()
        .exec(),
      this.clientModel.countDocuments(filter).exec(),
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
    idOrSlug: string,
    session?: ClientSession,
    options?: { activeOnly?: boolean },
  ): Promise<ClientDocument> {
    const trimmed = idOrSlug.trim();
    const queryOptions = session ? { session } : undefined;
    const client = Types.ObjectId.isValid(trimmed)
      ? await this.clientModel.findById(trimmed, null, queryOptions).exec()
      : await this.clientModel
          .findOne(
            {
              $or: [{ id: trimmed }, { slug: trimmed.toLowerCase() }],
            },
            null,
            queryOptions,
          )
          .exec();

    if (
      !client ||
      (options?.activeOnly && client.status !== StatusEnum.ACTIVE)
    ) {
      throw new NotFoundException(`Client with ID "${idOrSlug}" not found.`);
    }
    return client;
  }

  async update(
    idOrSlug: string,
    dto: UpdateClientDto,
    actorUserId?: string,
  ): Promise<ClientDocument> {
    try {
      return await runWithOptionalSession(
        this.clientModel,
        async (session) => {
          const client = await this.findOne(idOrSlug, session);

          const candidate: Partial<Client> = { ...dto };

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

          const updates = getChangedFields<Client, Client>(client.toObject(), {
            ...candidate,
            ...(updatedBy ? { updatedBy } : {}),
          });
          if (Object.keys(updates).length === 0) {
            return client;
          }

          const updated = await this.clientModel
            .findByIdAndUpdate(
              client._id,
              { $set: updates },
              {
                returnDocument: 'after',
                runValidators: true,
                ...(session ? { session } : {}),
              },
            )
            .exec();
          if (!updated) {
            throw new NotFoundException(
              `Client with ID "${idOrSlug}" not found.`,
            );
          }
          return updated;
        },
      );
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          formatDuplicateKeyMessage(
            error,
            'A client with this slug already exists.',
          ),
        );
      }
      throw error;
    }
  }

  async remove(idOrSlug: string): Promise<{ deleted: true; id: string }> {
    const client = await this.findOne(idOrSlug);
    await this.clientModel.findByIdAndDelete(client._id).exec();
    return { deleted: true, id: client.id };
  }
}
