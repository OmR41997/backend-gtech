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
import { CreateRoleDto } from './dto/create-role.dto';
import { QueryRoleDto } from './dto/query-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { UpsertModulePermissionDto } from './dto/upsert-module-permission.dto';
import { RolesService } from './roles.service';

@ApiTags('Roles')
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) { }

  @Post()
  @AccessAuthorization(ModuleEnum.ROLES)
  @ApiOperation({ summary: 'Create a new role' })
  @ApiResponse({ status: 201, description: 'Role created successfully.' })
  @ApiStandardResponses()
  async create(
    @Req() request: AuthenticatedRequest,
    @Body() createRoleDto: CreateRoleDto,
  ) {
    return this.rolesService.create(
      createRoleDto,
      request.user.id,
      request.accessContext,
    );
  }

  @Get()
  @AccessAuthorization(ModuleEnum.ROLES)
  @ApiOperation({ summary: 'List roles with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Roles retrieved successfully.' })
  @ApiStandardResponses()
  async findAll(@Query() query: QueryRoleDto, @Req() request: AuthenticatedRequest) {
    return this.rolesService.findAll(query, request.accessContext);
  }

  @Get(':id')
  @AccessAuthorization(ModuleEnum.ROLES)
  @ApiOperation({ summary: 'Get role by ID, code, or slug' })
  @ApiResponse({ status: 200, description: 'Role retrieved successfully.' })
  @ApiStandardResponses()
  async findOne(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.rolesService.findOne(id, undefined, request.accessContext);
  }

  @Patch(':id')
  @AccessAuthorization(ModuleEnum.ROLES)
  @ApiOperation({ summary: 'Update a role' })
  @ApiResponse({ status: 200, description: 'Role updated successfully.' })
  @ApiStandardResponses()
  async update(
    @Param('id') id: string,
    @Body() updateRoleDto: UpdateRoleDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.rolesService.update(id, updateRoleDto, request.accessContext);
  }

  @Delete(':id')
  @AccessAuthorization(ModuleEnum.ROLES)
  @ApiOperation({ summary: 'Delete a role' })
  @ApiResponse({ status: 200, description: 'Role deleted successfully.' })
  @ApiStandardResponses()
  async remove(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.rolesService.remove(id, request.accessContext);
  }

  @Patch(':id/permissions/:module')
  @AccessAuthorization(ModuleEnum.ROLES, 'update')
  @ApiOperation({
    summary: 'Add or update a single module permission inside a role',
  })
  @ApiParam({ name: 'module', enum: ModuleEnum })
  @ApiResponse({
    status: 200,
    description: 'Role module permission updated successfully.',
  })
  @ApiStandardResponses()
  async upsertModulePermission(
    @Param('id') id: string,
    @Param('module', new ParseEnumPipe(ModuleEnum)) module: ModuleEnum,
    @Body() dto: UpsertModulePermissionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.rolesService.upsertModulePermission(
      id,
      module,
      dto,
      request.accessContext,
    );
  }

  @Delete(':id/permissions/:module')
  @AccessAuthorization(ModuleEnum.ROLES, 'update')
  @ApiOperation({
    summary: 'Remove a single module permission from a role',
  })
  @ApiParam({ name: 'module', enum: ModuleEnum })
  @ApiResponse({
    status: 200,
    description: 'Role module permission removed successfully.',
  })
  @ApiStandardResponses()
  async removeModulePermission(
    @Param('id') id: string,
    @Param('module', new ParseEnumPipe(ModuleEnum)) module: ModuleEnum,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.rolesService.removeModulePermission(
      id,
      module,
      request.accessContext,
    );
  }

  @Patch(':id/policies/:policyId')
  @AccessAuthorization(ModuleEnum.ROLES, 'update')
  @ApiOperation({ summary: 'Attach an RBAC policy package to a role' })
  @ApiResponse({
    status: 200,
    description: 'Policy attached to the role successfully.',
  })
  @ApiStandardResponses()
  async attachPolicy(
    @Param('id') id: string,
    @Param('policyId') policyId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.rolesService.attachPolicy(id, policyId, request.accessContext);
  }

  @Delete(':id/policies/:policyId')
  @AccessAuthorization(ModuleEnum.ROLES, 'update')
  @ApiOperation({ summary: 'Detach an RBAC policy package from a role' })
  @ApiResponse({
    status: 200,
    description: 'Policy detached from the role successfully.',
  })
  @ApiStandardResponses()
  async detachPolicy(
    @Param('id') id: string,
    @Param('policyId') policyId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.rolesService.detachPolicy(id, policyId, request.accessContext);
  }
}
