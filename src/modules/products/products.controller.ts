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
import { CreateProductDto } from './dto/create-product.dto';
import { QueryProductDto } from './dto/query-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsService } from './products.service';

@ApiTags('Products')
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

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
