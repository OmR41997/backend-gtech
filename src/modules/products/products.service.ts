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
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { CreateProductDto } from './dto/create-product.dto';
import { ProductVariantDto } from './dto/product-variant.dto';
import { QueryProductDto } from './dto/query-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import {
  ProductCategoryEnum,
  ProductSortByEnum,
} from './enums/product.enum';
import { Product, ProductDocument } from './schemas/product.schema';
import { ProductVariant } from './schemas/product-variant.schema';

const HARDWARE_ONLY_FIELDS = ['brand', 'warranty', 'variants'] as const;
const SOFTWARE_ONLY_FIELDS = [
  'version',
  'platforms',
  'downloadUrl',
  'demoUrl',
  'systemRequirements',
] as const;

function hasProvidedValue(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  return value !== undefined && value !== null && value !== '';
}

function normalizeVariants(
  variants?: ProductVariantDto[],
): ProductVariant[] {
  if (!variants?.length) {
    return [];
  }
  return variants.map((variant) => ({
    name: variant.name,
    sku: variant.sku ?? null,
    imageUrl: variant.imageUrl,
    specs: variant.specs ?? [],
  }));
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name)
    private readonly productModel: Model<Product>,
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
  ) {}

  private assertCategoryCompatibility(
    category: ProductCategoryEnum,
    payload: CreateProductDto | UpdateProductDto,
  ): void {
    const record = payload as Record<string, unknown>;
    if (category === ProductCategoryEnum.SOFTWARE) {
      const invalidFields = HARDWARE_ONLY_FIELDS.filter((field) =>
        hasProvidedValue(record[field]),
      );
      if (invalidFields.length > 0) {
        throw new BadRequestException(
          `Hardware-only field(s) [${invalidFields.join(', ')}] are not allowed for software products.`,
        );
      }
      return;
    }

    const invalidFields = SOFTWARE_ONLY_FIELDS.filter((field) =>
      hasProvidedValue(record[field]),
    );
    if (invalidFields.length > 0) {
      throw new BadRequestException(
        `Software-only field(s) [${invalidFields.join(', ')}] are not allowed for hardware products.`,
      );
    }
  }

  async create(
    dto: CreateProductDto,
    actorUserId?: string,
  ): Promise<ProductDocument> {
    this.assertCategoryCompatibility(dto.category, dto);
    const isSoftware = dto.category === ProductCategoryEnum.SOFTWARE;

    try {
      return await runWithOptionalSession(
        this.productModel,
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

          const [product] = await this.productModel.create(
            [
              {
                id: generatePublicId('PRD'),
                category: dto.category,
                subCategory: dto.subCategory ?? null,
                name: dto.name,
                imageUrl: dto.imageUrl,
                imageAlt: dto.imageAlt ?? null,
                summary: dto.summary,
                features: dto.features ?? [],
                note: dto.note ?? null,
                isFeatured: dto.isFeatured ?? false,
                order: dto.order ?? 0,
                status: StatusEnum.ACTIVE,
                // Software-specific
                version: isSoftware ? (dto.version ?? null) : null,
                platforms: isSoftware ? (dto.platforms ?? []) : [],
                downloadUrl: isSoftware ? (dto.downloadUrl ?? null) : null,
                demoUrl: isSoftware ? (dto.demoUrl ?? null) : null,
                systemRequirements: isSoftware
                  ? (dto.systemRequirements ?? [])
                  : [],
                // Hardware-specific
                brand: !isSoftware ? (dto.brand ?? null) : null,
                warranty: !isSoftware ? (dto.warranty ?? null) : null,
                variants: !isSoftware ? normalizeVariants(dto.variants) : [],
                ...(createdBy ? { createdBy } : {}),
              },
            ],
            options,
          );
          return product;
        },
      );
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          formatDuplicateKeyMessage(
            error,
            'A product with this slug already exists.',
          ),
        );
      }
      throw error;
    }
  }

  async findAll(
    query: QueryProductDto = {},
    options?: { activeOnly?: boolean },
  ): Promise<{ data: Record<string, unknown>[]; meta: MetaResponse }> {
    const {
      page = 1,
      limit = 10,
      search,
      category,
      subCategory,
      platform,
      isFeatured,
      status,
      sortBy = ProductSortByEnum.ORDER,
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
    if (category) {
      filter.category = category;
    }
    if (subCategory) {
      filter.subCategory = new RegExp(`^${escapeRegex(subCategory)}$`, 'i');
    }
    if (platform) {
      filter.platforms = platform;
    }
    if (typeof isFeatured === 'boolean') {
      filter.isFeatured = isFeatured;
    }
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { name: regex },
        { slug: regex },
        { summary: regex },
        { subCategory: regex },
        { brand: regex },
        { features: regex },
        { 'variants.name': regex },
      ];
    }

    const allowedSortFields = Object.values(ProductSortByEnum);
    const safeSortBy = allowedSortFields.includes(sortBy)
      ? sortBy
      : ProductSortByEnum.ORDER;
    const sortDirection = orderBy === ORDER.DESC ? -1 : 1;
    const sortSpec: Record<string, 1 | -1> = {
      [safeSortBy]: sortDirection,
      createdAt: -1,
    };

    const [items, total] = await Promise.all([
      this.productModel
        .find(filter)
        .sort(sortSpec)
        .skip(skip)
        .limit(pageSize)
        .lean()
        .exec(),
      this.productModel.countDocuments(filter).exec(),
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
  ): Promise<ProductDocument> {
    const trimmed = idOrSlug.trim();
    const queryOptions = session ? { session } : undefined;
    const product = Types.ObjectId.isValid(trimmed)
      ? await this.productModel.findById(trimmed, null, queryOptions).exec()
      : await this.productModel
          .findOne(
            {
              $or: [{ id: trimmed }, { slug: trimmed.toLowerCase() }],
            },
            null,
            queryOptions,
          )
          .exec();

    if (
      !product ||
      (options?.activeOnly && product.status !== StatusEnum.ACTIVE)
    ) {
      throw new NotFoundException(`Product with ID "${idOrSlug}" not found.`);
    }
    return product;
  }

  async update(
    idOrSlug: string,
    dto: UpdateProductDto,
    actorUserId?: string,
  ): Promise<ProductDocument> {
    try {
      return await runWithOptionalSession(
        this.productModel,
        async (session) => {
          const product = await this.findOne(idOrSlug, session);
          const nextCategory = dto.category ?? product.category;
          const categoryChanged = nextCategory !== product.category;

          this.assertCategoryCompatibility(nextCategory, dto);

          const candidate: Partial<Product> = {
            ...dto,
            ...(dto.variants !== undefined
              ? { variants: normalizeVariants(dto.variants) }
              : {}),
          };

          // Clear fields belonging exclusively to the previous category on switch
          if (categoryChanged) {
            if (nextCategory === ProductCategoryEnum.SOFTWARE) {
              candidate.brand = null;
              candidate.warranty = null;
              candidate.variants = [];
            } else {
              candidate.version = null;
              candidate.platforms = [];
              candidate.downloadUrl = null;
              candidate.demoUrl = null;
              candidate.systemRequirements = [];
            }
          }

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

          const updates = getChangedFields<Product, Product>(
            product.toObject(),
            {
              ...candidate,
              ...(updatedBy ? { updatedBy } : {}),
            },
          );
          if (Object.keys(updates).length === 0) {
            return product;
          }

          const updated = await this.productModel
            .findByIdAndUpdate(
              product._id,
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
              `Product with ID "${idOrSlug}" not found.`,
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
            'A product with this slug already exists.',
          ),
        );
      }
      throw error;
    }
  }

  async remove(idOrSlug: string): Promise<{ deleted: true; id: string }> {
    const product = await this.findOne(idOrSlug);
    await this.productModel.findByIdAndDelete(product._id).exec();
    return { deleted: true, id: product.id };
  }
}
