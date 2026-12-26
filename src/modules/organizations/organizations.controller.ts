import { Controller, Get, Param, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ModuleEnum } from '@common/enums/module.enum';
import type { AuthenticatedRequest } from '@common/interfaces/authenticated.interface';
import { AccessAuthorization } from '@core/decorators/access-authorization.decorator';
import { ApiStandardResponses } from '@core/decorators/api-standard-responses.decorator';
import { QueryOrganizationDto } from './dto/query-organization.dto';
import { OrganizationsService } from './organizations.service';

@ApiTags('Organizations')
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) { }

  @Get()
  @AccessAuthorization(ModuleEnum.ORGANIZATIONS)
  @ApiOperation({ summary: 'List organizations with filtering and pagination' })
  @ApiResponse({
    status: 200,
    description: 'Organizations retrieved successfully.',
  })
  @ApiStandardResponses()
  async findAll(
    @Query() query: QueryOrganizationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizationsService.findAll(query, request.accessContext);
  }

  @Get(':id')
  @AccessAuthorization(ModuleEnum.ORGANIZATIONS)
  @ApiOperation({ summary: 'Get organization by ID, code, or slug' })
  @ApiResponse({
    status: 200,
    description: 'Organization retrieved successfully.',
  })
  @ApiStandardResponses()
  async findOne(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.organizationsService.findOne(
      id,
      undefined,
      request.accessContext,
    );
  }
}
