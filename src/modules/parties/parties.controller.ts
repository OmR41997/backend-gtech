import { Controller, Get, Param, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ModuleEnum } from '@common/enums/module.enum';
import type { AuthenticatedRequest } from '@common/interfaces/authenticated.interface';
import { AccessAuthorization } from '@core/decorators/access-authorization.decorator';
import { ApiStandardResponses } from '@core/decorators/api-standard-responses.decorator';
import { QueryPartyDto } from './dto/query-party.dto';
import { PartiesService } from './parties.service';

@ApiTags('Parties')
@Controller('parties')
export class PartiesController {
  constructor(private readonly partiesService: PartiesService) { }

  @Get()
  @AccessAuthorization(ModuleEnum.PARTIES)
  @ApiOperation({ summary: 'List parties with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Parties retrieved successfully.' })
  @ApiStandardResponses()
  async findAll(
    @Query() query: QueryPartyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.partiesService.findAll(query, request.accessContext);
  }

  @Get(':id')
  @AccessAuthorization(ModuleEnum.PARTIES)
  @ApiOperation({ summary: 'Get party by ID' })
  @ApiResponse({ status: 200, description: 'Party retrieved successfully.' })
  @ApiStandardResponses()
  async findOne(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.partiesService.findOne(id, request.accessContext);
  }
}
