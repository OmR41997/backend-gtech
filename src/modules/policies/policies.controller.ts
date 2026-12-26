import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseEnumPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ModuleEnum } from '@common/enums/module.enum';
import type { AuthenticatedRequest } from '@common/interfaces/authenticated.interface';
import { AccessAuthorization } from '@core/decorators/access-authorization.decorator';
import { ApiStandardResponses } from '@core/decorators/api-standard-responses.decorator';
import { UpsertModulePermissionDto } from '@module/roles/dto/upsert-module-permission.dto';
import { CreatePolicyDto } from './dto/create-policy.dto';
import { QueryPolicyDto } from './dto/query-policy.dto';
import { UpdatePolicyDto } from './dto/update-policy.dto';
import { PoliciesService } from './policies.service';

@ApiTags('RBAC Policies')
@Controller('policies')
export class PoliciesController {
  constructor(private readonly policiesService: PoliciesService) { }

  @Post()
  @AccessAuthorization(ModuleEnum.POLICIES)
  @ApiOperation({ summary: 'Create a reusable RBAC policy package' })
  @ApiResponse({ status: 201, description: 'Policy created successfully.' })
  @ApiStandardResponses()
  async create(
    @Req() request: AuthenticatedRequest,
    @Body() createPolicyDto: CreatePolicyDto,
  ) {
    return this.policiesService.create(
      createPolicyDto,
      request.user.id,
      request.accessContext,
    );
  }

  @Get()
  @AccessAuthorization(ModuleEnum.POLICIES)
  @ApiOperation({ summary: 'List RBAC policies with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Policies retrieved successfully.' })
  @ApiStandardResponses()
  async findAll(
    @Query() query: QueryPolicyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.policiesService.findAll(query, request.accessContext);
  }

  @Get(':id')
  @AccessAuthorization(ModuleEnum.POLICIES)
  @ApiOperation({ summary: 'Get an RBAC policy by ID or slug' })
  @ApiResponse({ status: 200, description: 'Policy retrieved successfully.' })
  @ApiStandardResponses()
  async findOne(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.policiesService.findOne(id, undefined, request.accessContext);
  }

  @Patch(':id')
  @AccessAuthorization(ModuleEnum.POLICIES)
  @ApiOperation({ summary: 'Update an RBAC policy package' })
  @ApiResponse({ status: 200, description: 'Policy updated successfully.' })
  @ApiStandardResponses()
  async update(
    @Param('id') id: string,
    @Body() updatePolicyDto: UpdatePolicyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.policiesService.update(
      id,
      updatePolicyDto,
      request.accessContext,
    );
  }

  @Delete(':id')
  @AccessAuthorization(ModuleEnum.POLICIES)
  @ApiOperation({
    summary: 'Delete an RBAC policy and detach it from roles and organizations',
  })
  @ApiResponse({ status: 200, description: 'Policy deleted successfully.' })
  @ApiStandardResponses()
  async remove(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.policiesService.remove(id, request.accessContext);
  }

  @Patch(':id/permissions/:module')
  @AccessAuthorization(ModuleEnum.POLICIES, 'update')
  @ApiOperation({
    summary: 'Add or update a single module permission inside an RBAC policy',
  })
  @ApiParam({ name: 'module', enum: ModuleEnum })
  @ApiResponse({
    status: 200,
    description: 'Policy module permission updated successfully.',
  })
  @ApiStandardResponses()
  async upsertModulePermission(
    @Param('id') id: string,
    @Param('module', new ParseEnumPipe(ModuleEnum)) module: ModuleEnum,
    @Body() dto: UpsertModulePermissionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.policiesService.upsertModulePermission(
      id,
      module,
      dto,
      request.accessContext,
    );
  }

  @Delete(':id/permissions/:module')
  @AccessAuthorization(ModuleEnum.POLICIES, 'update')
  @ApiOperation({
    summary: 'Remove a single module permission from an RBAC policy',
  })
  @ApiParam({ name: 'module', enum: ModuleEnum })
  @ApiResponse({
    status: 200,
    description: 'Policy module permission removed successfully.',
  })
  @ApiStandardResponses()
  async removeModulePermission(
    @Param('id') id: string,
    @Param('module', new ParseEnumPipe(ModuleEnum)) module: ModuleEnum,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.policiesService.removeModulePermission(
      id,
      module,
      request.accessContext,
    );
  }
}
