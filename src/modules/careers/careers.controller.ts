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
import { CreateCareerApplicationDto } from './dto/create-career-application.dto';
import { CreateCareerPostDto } from './dto/create-post.dto';
import { QueryCareerApplicationDto } from './dto/query-career-application.dto';
import { QueryCareerPostDto } from './dto/query-career-post.dto';
import { UpdateCareerApplicationDto } from './dto/update-career-application.dto';
import { UpdateCareerPostDto } from './dto/update-career-post.dto';
import { CareersService } from './careers.service';

@ApiTags('Careers')
@Controller('careers')
export class CareersController {
  constructor(private readonly careersService: CareersService) {}

  @Post('posts')
  @AccessAuthorization(ModuleEnum.CAREERS)
  @ApiOperation({ summary: 'Create a new career post' })
  @ApiResponse({
    status: 201,
    description: 'Career post created successfully.',
  })
  @ApiStandardResponses()
  async createCareerPost(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateCareerPostDto,
  ) {
    return this.careersService.createCareerPost(dto, request.user.id);
  }

  @Get('posts')
  @ApiOperation({
    summary: 'List published career posts with filtering and pagination',
  })
  @ApiResponse({
    status: 200,
    description: 'Published career posts retrieved successfully.',
  })
  @ApiStandardResponses()
  async findAllCareerPost(@Query() query: QueryCareerPostDto) {
    return this.careersService.findAllCareerPost(query, {
      publishedOnly: true,
    });
  }

  @Get('posts/admin')
  @AccessAuthorization(ModuleEnum.CAREERS, 'read')
  @ApiOperation({
    summary: 'List all career posts (including drafts and closed)',
  })
  @ApiResponse({
    status: 200,
    description: 'Career posts retrieved successfully.',
  })
  @ApiStandardResponses()
  async findAllCareerPostAdmin(@Query() query: QueryCareerPostDto) {
    return this.careersService.findAllCareerPost(query);
  }

  @Get('posts/admin/:id')
  @AccessAuthorization(ModuleEnum.CAREERS, 'read')
  @ApiOperation({
    summary: 'Get any career post by ID, public ID, or slug (including drafts)',
  })
  @ApiResponse({
    status: 200,
    description: 'Career post retrieved successfully.',
  })
  @ApiStandardResponses()
  async findOneCareerPostAdmin(@Param('id') id: string) {
    return this.careersService.findOneCareerPost(id);
  }

  @Get('posts/:id')
  @ApiOperation({
    summary: 'Get a published career post by ID, public ID, or slug',
  })
  @ApiResponse({
    status: 200,
    description: 'Career post retrieved successfully.',
  })
  @ApiStandardResponses()
  async findOneCareerPost(@Param('id') id: string) {
    return this.careersService.findOneCareerPost(id, undefined, {
      publishedOnly: true,
    });
  }

  @Patch('posts/:id')
  @AccessAuthorization(ModuleEnum.CAREERS)
  @ApiOperation({ summary: 'Update a career post' })
  @ApiResponse({
    status: 200,
    description: 'Career post updated successfully.',
  })
  @ApiStandardResponses()
  async updateCareerPost(
    @Param('id') id: string,
    @Body() dto: UpdateCareerPostDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.careersService.updateCareerPost(id, dto, request.user.id);
  }

  @Delete('posts/:id')
  @AccessAuthorization(ModuleEnum.CAREERS)
  @ApiOperation({ summary: 'Delete a career post' })
  @ApiResponse({
    status: 200,
    description: 'Career post deleted successfully.',
  })
  @ApiStandardResponses()
  async deleteCareerPost(@Param('id') id: string) {
    return this.careersService.deleteCareerPost(id);
  }

  @Post('applications')
  @ApiOperation({ summary: 'Submit a job application for a published post' })
  @ApiResponse({
    status: 201,
    description: 'Application submitted successfully.',
  })
  @ApiStandardResponses()
  async createApplicationRequest(@Body() dto: CreateCareerApplicationDto) {
    return this.careersService.createApplicationRequest(dto);
  }

  @Get('applications')
  @AccessAuthorization(ModuleEnum.CAREERS)
  @ApiOperation({
    summary: 'List career applications with filtering and pagination',
  })
  @ApiResponse({
    status: 200,
    description: 'Career applications retrieved successfully.',
  })
  @ApiStandardResponses()
  async findAllApplicationRequest(@Query() query: QueryCareerApplicationDto) {
    return this.careersService.findAllApplicationRequest(query);
  }

  @Get('applications/:id')
  @AccessAuthorization(ModuleEnum.CAREERS)
  @ApiOperation({ summary: 'Get a career application by ID or public ID' })
  @ApiResponse({
    status: 200,
    description: 'Career application retrieved successfully.',
  })
  @ApiStandardResponses()
  async findOneCareerApplicationRequest(@Param('id') id: string) {
    return this.careersService.findOneCareerApplicationRequest(id);
  }

  @Patch('applications/:id')
  @AccessAuthorization(ModuleEnum.CAREERS)
  @ApiOperation({ summary: 'Update a career application or its status' })
  @ApiResponse({
    status: 200,
    description: 'Career application updated successfully.',
  })
  @ApiStandardResponses()
  async updateApplicationRequest(
    @Param('id') id: string,
    @Body() dto: UpdateCareerApplicationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.careersService.updateApplicationRequest(
      id,
      dto,
      request.user.id,
    );
  }

  @Delete('applications/:id')
  @AccessAuthorization(ModuleEnum.CAREERS)
  @ApiOperation({ summary: 'Delete a career application' })
  @ApiResponse({
    status: 200,
    description: 'Career application deleted successfully.',
  })
  @ApiStandardResponses()
  async deleteApplicationRequest(@Param('id') id: string) {
    return this.careersService.deleteApplicationRequest(id);
  }
}
