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
import { ModuleEnum } from '@common/enums/module.enum';
import type { AuthenticatedRequest } from '@common/interfaces/authenticated.interface';
import { AccessAuthorization } from '@core/decorators/access-authorization.decorator';
import { ApiStandardResponses } from '@core/decorators/api-standard-responses.decorator';
import { CreateTestimonialDto } from './dto/create-testimonial.dto';
import { QueryTestimonialDto } from './dto/query-testimonial.dto';
import { UpdateTestimonialDto } from './dto/update-testimonial.dto';
import { TestimonialsService } from './testimonials.service';

@ApiTags('Testimonials')
@Controller('testimonials')
export class TestimonialsController {
  constructor(private readonly testimonialsService: TestimonialsService) {}

  @Post()
  @AccessAuthorization(ModuleEnum.TESTIMONIALS)
  @ApiOperation({ summary: 'Create a new testimonial' })
  @ApiResponse({
    status: 201,
    description: 'Testimonial created successfully.',
  })
  @ApiStandardResponses()
  async create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateTestimonialDto,
  ) {
    return this.testimonialsService.create(dto, request.user.id);
  }

  @Get()
  @ApiOperation({ summary: 'List testimonials with filtering and pagination' })
  @ApiResponse({
    status: 200,
    description: 'Testimonials retrieved successfully.',
  })
  @ApiStandardResponses()
  async findAll(@Query() query: QueryTestimonialDto) {
    return this.testimonialsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a testimonial by ID or public ID' })
  @ApiResponse({
    status: 200,
    description: 'Testimonial retrieved successfully.',
  })
  @ApiStandardResponses()
  async findOne(@Param('id') id: string) {
    return this.testimonialsService.findOne(id);
  }

  @Patch(':id')
  @AccessAuthorization(ModuleEnum.TESTIMONIALS)
  @ApiOperation({ summary: 'Update a testimonial' })
  @ApiResponse({
    status: 200,
    description: 'Testimonial updated successfully.',
  })
  @ApiStandardResponses()
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateTestimonialDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.testimonialsService.update(id, dto, request.user.id);
  }

  @Delete(':id')
  @AccessAuthorization(ModuleEnum.TESTIMONIALS)
  @ApiOperation({ summary: 'Delete a testimonial' })
  @ApiResponse({
    status: 200,
    description: 'Testimonial deleted successfully.',
  })
  @ApiStandardResponses()
  async remove(@Param('id') id: string) {
    return this.testimonialsService.remove(id);
  }
}
