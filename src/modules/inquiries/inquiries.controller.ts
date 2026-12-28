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
import { CreateInquiryDto } from './dto/create-inquiry.dto';
import { QueryInquiryDto } from './dto/query-inquiry.dto';
import { UpdateInquiryDto } from './dto/update-inquiry.dto';
import { InquiriesService } from './inquiries.service';

@ApiTags('Inquiries')
@Controller('inquiries')
export class InquiriesController {
  constructor(private readonly inquiriesService: InquiriesService) {}

  @Post()
  @ApiOperation({ summary: 'Submit a new inquiry' })
  @ApiResponse({ status: 201, description: 'Inquiry submitted successfully.' })
  @ApiStandardResponses()
  async create(@Body() dto: CreateInquiryDto) {
    return this.inquiriesService.create(dto);
  }

  @Get()
  @AccessAuthorization(ModuleEnum.INQUIRIES)
  @ApiOperation({ summary: 'List inquiries with filtering and pagination' })
  @ApiResponse({
    status: 200,
    description: 'Inquiries retrieved successfully.',
  })
  @ApiStandardResponses()
  async findAll(@Query() query: QueryInquiryDto) {
    return this.inquiriesService.findAll(query);
  }

  @Get(':id')
  @AccessAuthorization(ModuleEnum.INQUIRIES)
  @ApiOperation({ summary: 'Get an inquiry by ID or public ID' })
  @ApiResponse({ status: 200, description: 'Inquiry retrieved successfully.' })
  @ApiStandardResponses()
  async findOne(@Param('id') id: string) {
    return this.inquiriesService.findOne(id);
  }

  @Patch(':id')
  @AccessAuthorization(ModuleEnum.INQUIRIES)
  @ApiOperation({ summary: 'Update an inquiry or its status' })
  @ApiResponse({ status: 200, description: 'Inquiry updated successfully.' })
  @ApiStandardResponses()
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateInquiryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.inquiriesService.update(id, dto, request.user.id);
  }

  @Delete(':id')
  @AccessAuthorization(ModuleEnum.INQUIRIES)
  @ApiOperation({ summary: 'Delete an inquiry' })
  @ApiResponse({ status: 200, description: 'Inquiry deleted successfully.' })
  @ApiStandardResponses()
  async remove(@Param('id') id: string) {
    return this.inquiriesService.remove(id);
  }
}
