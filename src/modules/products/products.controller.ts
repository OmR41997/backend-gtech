import { ModuleEnum } from '@common/enums/module.enum';
import type { AuthenticatedRequest } from '@common/interfaces/authenticated.interface';
import { AccessAuthorization } from '@core/decorators/access-authorization.decorator';
import { ApiStandardResponses } from '@core/decorators/api-standard-responses.decorator';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { QueryCategoryDto } from './dto/query-category.dto';
import { QueryProductDto } from './dto/query-product.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsService } from './products.service';

@ApiTags('Products')
@Controller('products')
export class ProductsController {
  constructor(
    private readonly productsService: ProductsService,
    private readonly categoriesService: CategoriesService,
  ) {}

  /* --------------------------- Categories --------------------------- */

  @Post('categories')
  @AccessAuthorization(ModuleEnum.PRODUCTS)
  @ApiOperation({ summary: 'Create a product category (optional parent)' })
  @ApiResponse({ status: 201, description: 'Category created successfully.' })
  @ApiStandardResponses()
  async createCategory(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateCategoryDto,
  ) {
    return this.categoriesService.create(dto, request.user.id);
  }

  @Get('categories/tree')
  @ApiOperation({ summary: 'Get active categories as a nested parent-child tree' })
  @ApiResponse({
    status: 200,
    description: 'Active category tree retrieved successfully.',
  })
  @ApiStandardResponses()
  async findCategoryTree() {
    return this.categoriesService.findTree({ activeOnly: true });
  }

  @Get('categories/admin/tree')
  @AccessAuthorization(ModuleEnum.PRODUCTS, 'read')
  @ApiOperation({
    summary: 'Get all categories (including inactive) as a nested tree',
  })
  @ApiResponse({
    status: 200,
    description: 'Category tree retrieved successfully.',
  })
  @ApiStandardResponses()
  async findCategoryTreeAdmin() {
    return this.categoriesService.findTree();
  }

  @Get('categories/admin')
  @AccessAuthorization(ModuleEnum.PRODUCTS, 'read')
  @ApiOperation({ summary: 'List all categories including inactive ones' })
  @ApiResponse({
    status: 200,
    description: 'Categories retrieved successfully.',
  })
  @ApiStandardResponses()
  async findAllCategoriesAdmin(@Query() query: QueryCategoryDto) {
    return this.categoriesService.findAll(query);
  }

  @Get('categories/admin/:id')
  @AccessAuthorization(ModuleEnum.PRODUCTS, 'read')
  @ApiOperation({
    summary: 'Get any category by ObjectId, public ID, or slug',
  })
  @ApiResponse({
    status: 200,
    description: 'Category retrieved successfully.',
  })
  @ApiStandardResponses()
  async findOneCategoryAdmin(@Param('id') id: string) {
    return this.categoriesService.findOne(id);
  }

  @Get('categories')
  @ApiOperation({
    summary: 'List active categories (filterable by parentId or "root")',
  })
  @ApiResponse({
    status: 200,
    description: 'Active categories retrieved successfully.',
  })
  @ApiStandardResponses()
  async findAllCategories(@Query() query: QueryCategoryDto) {
    return this.categoriesService.findAll(query, { activeOnly: true });
  }

  @Get('categories/:id')
  @ApiOperation({
    summary: 'Get an active category by ObjectId, public ID, or slug',
  })
  @ApiResponse({
    status: 200,
    description: 'Category retrieved successfully.',
  })
  @ApiStandardResponses()
  async findOneCategory(@Param('id') id: string) {
    return this.categoriesService.findOne(id, undefined, { activeOnly: true });
  }

  @Patch('categories/:id')
  @AccessAuthorization(ModuleEnum.PRODUCTS)
  @ApiOperation({ summary: 'Update a category, its parent, or status' })
  @ApiResponse({ status: 200, description: 'Category updated successfully.' })
  @ApiStandardResponses()
  async updateCategory(
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.categoriesService.update(id, dto, request.user.id);
  }

  @Delete('categories/:id')
  @AccessAuthorization(ModuleEnum.PRODUCTS)
  @ApiOperation({ summary: 'Delete a category (blocked if children or products exist)' })
  @ApiResponse({ status: 200, description: 'Category deleted successfully.' })
  @ApiStandardResponses()
  async removeCategory(@Param('id') id: string) {
    return this.categoriesService.remove(id);
  }

  /* ---------------------------- Products ---------------------------- */

  @Post()
  @AccessAuthorization(ModuleEnum.PRODUCTS)
  @ApiOperation({ summary: 'Create a hardware or software product' })
  @ApiResponse({ status: 201, description: 'Product created successfully.' })
  @ApiStandardResponses()
  async create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateProductDto,
  ) {
    return this.productsService.create(dto, request.user.id);
  }

  @Get()
  @ApiOperation({
    summary:
      'List active products (filterable by category: hardware | software)',
  })
  @ApiResponse({
    status: 200,
    description: 'Active products retrieved successfully.',
  })
  @ApiStandardResponses()
  async findAll(@Query() query: QueryProductDto) {
    return this.productsService.findAll(query, { activeOnly: true });
  }

  @Get('admin')
  @AccessAuthorization(ModuleEnum.PRODUCTS, 'read')
  @ApiOperation({
    summary: 'List all products including inactive ones',
  })
  @ApiResponse({
    status: 200,
    description: 'Products retrieved successfully.',
  })
  @ApiStandardResponses()
  async findAllAdmin(@Query() query: QueryProductDto) {
    return this.productsService.findAll(query);
  }

  @Get('admin/:id')
  @AccessAuthorization(ModuleEnum.PRODUCTS, 'read')
  @ApiOperation({
    summary: 'Get any product by ObjectId, public ID, or slug',
  })
  @ApiResponse({
    status: 200,
    description: 'Product retrieved successfully.',
  })
  @ApiStandardResponses()
  async findOneAdmin(@Param('id') id: string) {
    return this.productsService.findOne(id);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get an active product by ObjectId, public ID, or slug',
  })
  @ApiResponse({
    status: 200,
    description: 'Product retrieved successfully.',
  })
  @ApiStandardResponses()
  async findOne(@Param('id') id: string) {
    return this.productsService.findOne(id, undefined, { activeOnly: true });
  }

  @Patch(':id')
  @AccessAuthorization(ModuleEnum.PRODUCTS)
  @ApiOperation({ summary: 'Update a hardware or software product' })
  @ApiResponse({ status: 200, description: 'Product updated successfully.' })
  @ApiStandardResponses()
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.productsService.update(id, dto, request.user.id);
  }

  @Delete(':id')
  @AccessAuthorization(ModuleEnum.PRODUCTS)
  @ApiOperation({ summary: 'Delete a product' })
  @ApiResponse({ status: 200, description: 'Product deleted successfully.' })
  @ApiStandardResponses()
  async remove(@Param('id') id: string) {
    return this.productsService.remove(id);
  }
}
