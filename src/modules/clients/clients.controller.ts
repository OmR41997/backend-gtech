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
import { ClientsService } from './clients.service';
import { CreateClientDto } from './dto/create-client.dto';
import { QueryClientDto } from './dto/query-client.dto';
import { UpdateClientDto } from './dto/update-client.dto';

@ApiTags('Clients')
@Controller('clients')
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  @Post()
  @AccessAuthorization(ModuleEnum.CLIENTS)
  @ApiOperation({ summary: 'Create a new client' })
  @ApiResponse({ status: 201, description: 'Client created successfully.' })
  @ApiStandardResponses()
  async create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateClientDto,
  ) {
    return this.clientsService.create(dto, request.user.id);
  }

  @Get()
  @ApiOperation({
    summary: 'List active clients (filterable by industry, country, search)',
  })
  @ApiResponse({
    status: 200,
    description: 'Active clients retrieved successfully.',
  })
  @ApiStandardResponses()
  async findAll(@Query() query: QueryClientDto) {
    return this.clientsService.findAll(query, { activeOnly: true });
  }

  @Get('admin')
  @AccessAuthorization(ModuleEnum.CLIENTS, 'read')
  @ApiOperation({
    summary: 'List all clients including inactive ones',
  })
  @ApiResponse({
    status: 200,
    description: 'Clients retrieved successfully.',
  })
  @ApiStandardResponses()
  async findAllAdmin(@Query() query: QueryClientDto) {
    return this.clientsService.findAll(query);
  }

  @Get('admin/:id')
  @AccessAuthorization(ModuleEnum.CLIENTS, 'read')
  @ApiOperation({
    summary: 'Get any client by ObjectId, public ID, or slug',
  })
  @ApiResponse({
    status: 200,
    description: 'Client retrieved successfully.',
  })
  @ApiStandardResponses()
  async findOneAdmin(@Param('id') id: string) {
    return this.clientsService.findOne(id);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get an active client by ObjectId, public ID, or slug',
  })
  @ApiResponse({
    status: 200,
    description: 'Client retrieved successfully.',
  })
  @ApiStandardResponses()
  async findOne(@Param('id') id: string) {
    return this.clientsService.findOne(id, undefined, { activeOnly: true });
  }

  @Patch(':id')
  @AccessAuthorization(ModuleEnum.CLIENTS)
  @ApiOperation({ summary: 'Update a client' })
  @ApiResponse({ status: 200, description: 'Client updated successfully.' })
  @ApiStandardResponses()
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateClientDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.clientsService.update(id, dto, request.user.id);
  }

  @Delete(':id')
  @AccessAuthorization(ModuleEnum.CLIENTS)
  @ApiOperation({ summary: 'Delete a client' })
  @ApiResponse({ status: 200, description: 'Client deleted successfully.' })
  @ApiStandardResponses()
  async remove(@Param('id') id: string) {
    return this.clientsService.remove(id);
  }
}
