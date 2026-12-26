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
import {
  ApiBody,
  ApiExtraModels,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { ModuleEnum } from '@common/enums/module.enum';
import type { AuthenticatedRequest } from '@common/interfaces/authenticated.interface';
import { AccessAuthorization } from '@core/decorators/access-authorization.decorator';
import { ApiStandardResponses } from '@core/decorators/api-standard-responses.decorator';
import {
  PatchAddressResourceDto,
  PatchBankAccountResourceDto,
  PatchContactResourceDto,
  PatchDocumentResourceDto,
  validatePartyChildPayload,
} from '@module/auth/dto/profile-resource.dto';
import { ProfileResourceEnum } from '@module/auth/enums/profile-resource.enum';
import {
  AssignUserRoleDto,
  ReassignUserRolesDto,
} from './dto/assign-user-role.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { QueryUserDto } from './dto/query-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @AccessAuthorization(ModuleEnum.USERS)
  @ApiOperation({ summary: 'Create a new user' })
  @ApiResponse({
    status: 201,
    description: 'The user has been successfully created.',
  })
  @ApiStandardResponses()
  async create(
    @Body() createUserDto: CreateUserDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.usersService.create(
      createUserDto,
      undefined,
      request.accessContext,
    );
  }

  @Get()
  @AccessAuthorization(ModuleEnum.USERS)
  @ApiOperation({ summary: 'Get all users with filtering and pagination' })
  @ApiResponse({
    status: 200,
    description: 'Users have been successfully retrieved.',
  })
  @ApiStandardResponses()
  async findAll(
    @Query() query: QueryUserDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.usersService.findAll(query, request.accessContext);
  }

  @Get(':id')
  @AccessAuthorization(ModuleEnum.USERS)
  @ApiOperation({ summary: 'Get user by ID' })
  @ApiResponse({
    status: 200,
    description: 'The user has been successfully retrieved.',
  })
  @ApiStandardResponses()
  async findOne(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.usersService.findByIdSanitized(
      id,
      undefined,
      request.accessContext,
    );
  }

  @Patch(':id')
  @AccessAuthorization(ModuleEnum.USERS)
  @ApiOperation({
    summary:
      'Update a user along with their party, organization, addresses, contacts, bank accounts, and documents',
  })
  @ApiResponse({
    status: 200,
    description: 'The user has been successfully updated.',
  })
  @ApiStandardResponses()
  async update(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.usersService.update(id, updateUserDto, request.accessContext);
  }

  @Delete(':id')
  @AccessAuthorization(ModuleEnum.USERS)
  @ApiOperation({ summary: 'Delete a user' })
  @ApiResponse({
    status: 200,
    description: 'The user has been successfully deleted.',
  })
  @ApiStandardResponses()
  async remove(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.usersService.remove(id, request.accessContext);
  }

  @Post(':id/roles')
  @AccessAuthorization(ModuleEnum.USERS, 'update')
  @ApiOperation({ summary: 'Assign an existing role to a user' })
  @ApiResponse({
    status: 201,
    description: 'The role has been assigned to the user.',
  })
  @ApiStandardResponses()
  async assignRole(
    @Param('id') id: string,
    @Body() dto: AssignUserRoleDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.usersService.assignRole(id, dto, request.accessContext);
  }

  @Patch(':id/roles')
  @AccessAuthorization(ModuleEnum.USERS, 'update')
  @ApiOperation({ summary: 'Reassign (replace) all roles for a user' })
  @ApiResponse({
    status: 200,
    description: 'The user roles have been reassigned.',
  })
  @ApiStandardResponses()
  async reassignRoles(
    @Param('id') id: string,
    @Body() dto: ReassignUserRolesDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.usersService.reassignRoles(id, dto, request.accessContext);
  }

  @Delete(':id/roles/:roleId')
  @AccessAuthorization(ModuleEnum.USERS, 'update')
  @ApiOperation({ summary: 'Unassign a role from a user' })
  @ApiResponse({
    status: 200,
    description: 'The role has been removed from the user.',
  })
  @ApiStandardResponses()
  async removeRole(
    @Param('id') id: string,
    @Param('roleId') roleId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.usersService.removeRole(id, roleId, request.accessContext);
  }

  @Patch(':id/organization/policies/:policyId')
  @AccessAuthorization(ModuleEnum.USERS, 'update')
  @ApiOperation({
    summary:
      'Attach an RBAC policy package to the user organization (admin/all scope only)',
  })
  @ApiResponse({
    status: 200,
    description: 'Policy attached to the organization successfully.',
  })
  @ApiStandardResponses()
  async attachOrganizationPolicy(
    @Param('id') id: string,
    @Param('policyId') policyId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.usersService.attachOrganizationPolicy(
      id,
      policyId,
      request.accessContext,
    );
  }

  @Delete(':id/organization/policies/:policyId')
  @AccessAuthorization(ModuleEnum.USERS, 'update')
  @ApiOperation({
    summary:
      'Detach an RBAC policy package from the user organization (admin/all scope only)',
  })
  @ApiResponse({
    status: 200,
    description: 'Policy detached from the organization successfully.',
  })
  @ApiStandardResponses()
  async detachOrganizationPolicy(
    @Param('id') id: string,
    @Param('policyId') policyId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.usersService.detachOrganizationPolicy(
      id,
      policyId,
      request.accessContext,
    );
  }

  @Patch(':id/:resource/:resourceId')
  @AccessAuthorization(ModuleEnum.USERS, 'update')
  @ApiExtraModels(
    PatchAddressResourceDto,
    PatchContactResourceDto,
    PatchBankAccountResourceDto,
    PatchDocumentResourceDto,
  )
  @ApiOperation({
    summary:
      'Update an existing address, contact, bank account, or document for a user',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Target user MongoDB _id or public USR ID.',
  })
  @ApiParam({
    name: 'resource',
    enum: ProfileResourceEnum,
    description: 'Profile resource type to update.',
  })
  @ApiParam({
    name: 'resourceId',
    type: String,
    description: 'Record MongoDB _id or public ID (ADR-/CNT-/BNK-/DOC-).',
  })
  @ApiBody({
    schema: {
      oneOf: [
        { $ref: getSchemaPath(PatchAddressResourceDto) },
        { $ref: getSchemaPath(PatchContactResourceDto) },
        { $ref: getSchemaPath(PatchBankAccountResourceDto) },
        { $ref: getSchemaPath(PatchDocumentResourceDto) },
      ],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'The user profile resource has been successfully updated.',
  })
  @ApiStandardResponses()
  async updateResource(
    @Param('id') id: string,
    @Param('resource', new ParseEnumPipe(ProfileResourceEnum))
    resource: ProfileResourceEnum,
    @Param('resourceId') resourceId: string,
    @Body() body: Record<string, unknown>,
    @Req() request: AuthenticatedRequest,
  ) {
    const dtoInstance = await validatePartyChildPayload(resource, body);
    await this.usersService.updatePartyChild(
      id,
      resource,
      resourceId,
      dtoInstance,
      request.accessContext,
    );
    const targetUser = Types.ObjectId.isValid(id)
      ? { _id: new Types.ObjectId(id) }
      : { id };
    return this.usersService.getProfile(targetUser);
  }

  @Delete(':id/:resource/:resourceId')
  @AccessAuthorization(ModuleEnum.USERS, 'update')
  @ApiOperation({
    summary:
      'Remove an existing address, contact, bank account, or document from a user',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Target user MongoDB _id or public USR ID.',
  })
  @ApiParam({
    name: 'resource',
    enum: ProfileResourceEnum,
    description: 'Profile resource type to remove.',
  })
  @ApiParam({
    name: 'resourceId',
    type: String,
    description: 'Record MongoDB _id or public ID (ADR-/CNT-/BNK-/DOC-).',
  })
  @ApiResponse({
    status: 200,
    description: 'The user profile resource has been successfully removed.',
  })
  @ApiStandardResponses()
  async removeResource(
    @Param('id') id: string,
    @Param('resource', new ParseEnumPipe(ProfileResourceEnum))
    resource: ProfileResourceEnum,
    @Param('resourceId') resourceId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.usersService.removePartyChild(
      id,
      resource,
      resourceId,
      request.accessContext,
    );
  }
}
