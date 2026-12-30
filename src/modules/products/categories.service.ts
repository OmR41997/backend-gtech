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
import { CreateCategoryDto } from './dto/create-category.dto';
import { QueryCategoryDto } from './dto/query-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { CategorySortByEnum } from './enums/category-sort.enum';
import { Category, CategoryDocument } from './schemas/category.schema';
import { Product } from './schemas/product.schema';

export interface CategoryTreeNode {
  _id: Types.ObjectId;
  id: string;
  name: string;
  slug: string;
  parentId?: Types.ObjectId | null;
  description?: string | null;
  imageUrl?: string | null;
  order: number;
  status: StatusEnum;
  children: CategoryTreeNode[];
}

@Injectable()
export class CategoriesService {
  constructor(
    @InjectModel(Category.name)
    private readonly categoryModel: Model<Category>,
    @InjectModel(Product.name)
    private readonly productModel: Model<Product>,
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
  ) {}

  async resolveCategory(
    idOrSlug: string,
    session?: ClientSession,
    label = 'Parent category',
  ): Promise<CategoryDocument> {
    const trimmed = idOrSlug.trim();
    const queryOptions = session ? { session } : undefined;
    const category = Types.ObjectId.isValid(trimmed)
      ? await this.categoryModel.findById(trimmed, null, queryOptions).exec()
      : await this.categoryModel
          .findOne(
            { $or: [{ id: trimmed }, { slug: trimmed.toLowerCase() }] },
            null,
            queryOptions,
          )
          .exec();

    if (!category) {
      throw new NotFoundException(
        `${label} with ID "${idOrSlug}" not found.`,
      );
    }
    return category;
  }

  async resolveCategoryWithRoot(
    idOrSlug: string,
    session?: ClientSession,
    label = 'Category',
  ): Promise<{ category: CategoryDocument; root: { _id: Types.ObjectId; slug: string; name: string } }> {
    const category = await this.resolveCategory(idOrSlug, session, label);
    const queryOptions = session ? { session } : undefined;
    const visited = new Set<string>([category._id.toString()]);

    let current: { _id: Types.ObjectId; slug: string; name: string; parentId?: Types.ObjectId | null } = {
      _id: category._id,
      slug: category.slug,
      name: category.name,
      parentId: category.parentId ?? null,
    };

    while (current.parentId) {
      const key = current.parentId.toString();
      if (visited.has(key)) break;
      visited.add(key);

      const parent = await this.categoryModel
        .findById(current.parentId, { _id: 1, slug: 1, name: 1, parentId: 1 }, queryOptions)
        .lean<{ _id: Types.ObjectId; slug: string; name: string; parentId?: Types.ObjectId | null }>()
        .exec();
      if (!parent) break;
      current = parent;
    }

    return {
      category,
      root: { _id: current._id, slug: current.slug, name: current.name },
    };
  }

  private async assertNoCycle(
    categoryId: Types.ObjectId,
    nextParentId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<void> {
    if (categoryId.equals(nextParentId)) {
      throw new BadRequestException('A category cannot be its own parent.');
    }

    const visited = new Set<string>([categoryId.toString()]);
    let cursorId: Types.ObjectId | null | undefined = nextParentId;
    const queryOptions = session ? { session } : undefined;

    while (cursorId) {
      const cursorKey = cursorId.toString();
      if (visited.has(cursorKey)) {
        throw new BadRequestException(
          'A category cannot be moved inside its own descendant.',
        );
      }
      visited.add(cursorKey);

      const ancestor = await this.categoryModel
        .findById(cursorId, { parentId: 1 }, queryOptions)
        .lean<{ parentId?: Types.ObjectId | null }>()
        .exec();

      cursorId = ancestor?.parentId ?? null;
    }
  }

  async create(
    dto: CreateCategoryDto,
    actorUserId?: string,
  ): Promise<CategoryDocument> {
    try {
      return await runWithOptionalSession(
        this.categoryModel,
        async (session) => {
          const options = session ? { session } : undefined;

          let parentObjectId: Types.ObjectId | null = null;
          if (dto.parentId) {
            const parent = await this.resolveCategory(
              dto.parentId,
              session,
              'Parent category',
            );
            parentObjectId = parent._id;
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

          const [category] = await this.categoryModel.create(
            [
              {
                id: generatePublicId('CAT'),
                name: dto.name,
                parentId: parentObjectId,
                description: dto.description ?? null,
                imageUrl: dto.imageUrl ?? null,
                order: dto.order ?? 0,
                status: StatusEnum.ACTIVE,
                ...(createdBy ? { createdBy } : {}),
              },
            ],
            options,
          );
          return category;
        },
      );
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          formatDuplicateKeyMessage(
            error,
            'A category with this slug already exists.',
          ),
        );
      }
      throw error;
    }
  }

  async findAll(
    query: QueryCategoryDto = {},
    options?: { activeOnly?: boolean },
  ): Promise<{ data: Record<string, unknown>[]; meta: MetaResponse }> {
    const {
      page = 1,
      limit = 20,
      search,
      parentId,
      status,
      sortBy = CategorySortByEnum.ORDER,
      orderBy = ORDER.ASC,
    } = query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 20));
    const skip = (currentPage - 1) * pageSize;

    const filter: Record<string, unknown> = {};
    if (options?.activeOnly) {
      filter.status = StatusEnum.ACTIVE;
    } else if (status) {
      filter.status = status;
    }

    if (parentId !== undefined) {
      const normalized = parentId.trim().toLowerCase();
      if (normalized === 'root' || normalized === 'null') {
        filter.parentId = null;
      } else {
        const parent = await this.resolveCategory(
          parentId,
          undefined,
          'Parent category',
        );
        filter.parentId = parent._id;
      }
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { name: regex },
        { slug: regex },
        { description: regex },
      ];
    }

    const allowedSortFields = Object.values(CategorySortByEnum);
    const safeSortBy = allowedSortFields.includes(sortBy)
      ? sortBy
      : CategorySortByEnum.ORDER;
    const sortDirection = orderBy === ORDER.DESC ? -1 : 1;
    const sortSpec: Record<string, 1 | -1> = {
      [safeSortBy]: sortDirection,
      ...(safeSortBy !== CategorySortByEnum.NAME ? { name: 1 } : {}),
    };

    const [items, total] = await Promise.all([
      this.categoryModel
        .find(filter)
        .populate('parentId', 'id name slug')
        .sort(sortSpec)
        .skip(skip)
        .limit(pageSize)
        .lean()
        .exec(),
      this.categoryModel.countDocuments(filter).exec(),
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

  async findTree(options?: {
    activeOnly?: boolean;
  }): Promise<CategoryTreeNode[]> {
    const filter: Record<string, unknown> = {};
    if (options?.activeOnly) {
      filter.status = StatusEnum.ACTIVE;
    }

    const items = await this.categoryModel
      .find(filter)
      .sort({ order: 1, name: 1 })
      .lean()
      .exec();

    const nodeMap = new Map<string, CategoryTreeNode>();
    for (const item of items) {
      const raw = item as unknown as Omit<CategoryTreeNode, 'children'>;
      const node: CategoryTreeNode = {
        ...raw,
        children: [],
      };
      nodeMap.set(raw._id.toString(), node);
    }

    const roots: CategoryTreeNode[] = [];
    for (const node of nodeMap.values()) {
      const parentKey = node.parentId?.toString();
      const parentNode = parentKey ? nodeMap.get(parentKey) : undefined;
      if (parentNode) {
        parentNode.children.push(node);
      } else {
        roots.push(node);
      }
    }

    return roots;
  }

  async findOne(
    idOrSlug: string,
    session?: ClientSession,
    options?: { activeOnly?: boolean },
  ): Promise<CategoryDocument> {
    const trimmed = idOrSlug.trim();
    const queryOptions = session ? { session } : undefined;
    const category = Types.ObjectId.isValid(trimmed)
      ? await this.categoryModel
          .findById(trimmed, null, queryOptions)
          .populate('parentId', 'id name slug')
          .exec()
      : await this.categoryModel
          .findOne(
            { $or: [{ id: trimmed }, { slug: trimmed.toLowerCase() }] },
            null,
            queryOptions,
          )
          .populate('parentId', 'id name slug')
          .exec();

    if (
      !category ||
      (options?.activeOnly && category.status !== StatusEnum.ACTIVE)
    ) {
      throw new NotFoundException(
        `Category with ID "${idOrSlug}" not found.`,
      );
    }
    return category;
  }

  async update(
    idOrSlug: string,
    dto: UpdateCategoryDto,
    actorUserId?: string,
  ): Promise<CategoryDocument> {
    try {
      return await runWithOptionalSession(
        this.categoryModel,
        async (session) => {
          const category = await this.findOne(idOrSlug, session);
          const candidate: Partial<Category> = {
            ...(dto.name !== undefined ? { name: dto.name } : {}),
            ...(dto.description !== undefined
              ? { description: dto.description }
              : {}),
            ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl } : {}),
            ...(dto.order !== undefined ? { order: dto.order } : {}),
            ...(dto.status !== undefined ? { status: dto.status } : {}),
          };

          if (dto.parentId !== undefined) {
            if (dto.parentId === null) {
              candidate.parentId = null;
            } else {
              const parent = await this.resolveCategory(
                dto.parentId,
                session,
                'Parent category',
              );
              await this.assertNoCycle(category._id, parent._id, session);
              candidate.parentId = parent._id;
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

          const existingObj = category.toObject();
          const currentParentRef = existingObj.parentId as
            | Types.ObjectId
            | { _id?: Types.ObjectId }
            | null
            | undefined;
          const normalizedParentId: Types.ObjectId | null =
            currentParentRef instanceof Types.ObjectId
              ? currentParentRef
              : currentParentRef &&
                  typeof currentParentRef === 'object' &&
                  '_id' in currentParentRef &&
                  currentParentRef._id
                ? currentParentRef._id
                : null;
          const normalizedCurrent = {
            ...existingObj,
            parentId: normalizedParentId,
          };

          const updates = getChangedFields<Category, Category>(
            normalizedCurrent,
            {
              ...candidate,
              ...(updatedBy ? { updatedBy } : {}),
            },
          );
          if (Object.keys(updates).length === 0) {
            return category;
          }

          const updated = await this.categoryModel
            .findByIdAndUpdate(
              category._id,
              { $set: updates },
              {
                returnDocument: 'after',
                runValidators: true,
                ...(session ? { session } : {}),
              },
            )
            .populate('parentId', 'id name slug')
            .exec();
          if (!updated) {
            throw new NotFoundException(
              `Category with ID "${idOrSlug}" not found.`,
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
            'A category with this slug already exists.',
          ),
        );
      }
      throw error;
    }
  }

  async remove(idOrSlug: string): Promise<{ deleted: true; id: string }> {
    const category = await this.findOne(idOrSlug);
    const [childCount, productCount] = await Promise.all([
      this.categoryModel.countDocuments({ parentId: category._id }).exec(),
      this.productModel.countDocuments({ categoryId: category._id }).exec(),
    ]);

    if (childCount > 0) {
      throw new ConflictException(
        'Cannot delete a category that still has child categories.',
      );
    }
    if (productCount > 0) {
      throw new ConflictException(
        'Cannot delete a category that is still assigned to products.',
      );
    }

    await this.categoryModel.findByIdAndDelete(category._id).exec();
    return { deleted: true, id: category.id };
  }
}
