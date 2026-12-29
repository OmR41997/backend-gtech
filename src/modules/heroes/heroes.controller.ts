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
import { CreateHeroDto } from './dto/create-hero.dto';
import { QueryHeroDto } from './dto/query-hero.dto';
import { UpdateHeroDto } from './dto/update-hero.dto';
import { HeroesService } from './heroes.service';

@ApiTags('Heroes')
@Controller('heroes')
export class HeroesController {
  constructor(private readonly heroesService: HeroesService) {}

  @Post()
  @AccessAuthorization(ModuleEnum.HEROES)
  @ApiOperation({ summary: 'Create a new hero slide' })
  @ApiResponse({ status: 201, description: 'Hero slide created successfully.' })
  @ApiStandardResponses()
  async create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateHeroDto,
  ) {
    return this.heroesService.create(dto, request.user.id);
  }

  @Get()
  @ApiOperation({ summary: 'List active hero slides for public display' })
  @ApiResponse({
    status: 200,
    description: 'Active hero slides retrieved successfully.',
  })
  @ApiStandardResponses()
  async findAll(@Query() query: QueryHeroDto) {
    return this.heroesService.findAll(query, { activeOnly: true });
  }

  @Get('admin')
  @AccessAuthorization(ModuleEnum.HEROES, 'read')
  @ApiOperation({ summary: 'List all hero slides including inactive ones' })
  @ApiResponse({
    status: 200,
    description: 'Hero slides retrieved successfully.',
  })
  @ApiStandardResponses()
  async findAllAdmin(@Query() query: QueryHeroDto) {
    return this.heroesService.findAll(query);
  }

  @Get('admin/:id')
  @AccessAuthorization(ModuleEnum.HEROES, 'read')
  @ApiOperation({ summary: 'Get any hero slide by ID or public ID' })
  @ApiResponse({
    status: 200,
    description: 'Hero slide retrieved successfully.',
  })
  @ApiStandardResponses()
  async findOneAdmin(@Param('id') id: string) {
    return this.heroesService.findOne(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an active hero slide by ID or public ID' })
  @ApiResponse({
    status: 200,
    description: 'Hero slide retrieved successfully.',
  })
  @ApiStandardResponses()
  async findOne(@Param('id') id: string) {
    return this.heroesService.findOne(id, undefined, { activeOnly: true });
  }

  @Patch(':id')
  @AccessAuthorization(ModuleEnum.HEROES)
  @ApiOperation({ summary: 'Update a hero slide' })
  @ApiResponse({ status: 200, description: 'Hero slide updated successfully.' })
  @ApiStandardResponses()
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateHeroDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.heroesService.update(id, dto, request.user.id);
  }

  @Delete(':id')
  @AccessAuthorization(ModuleEnum.HEROES)
  @ApiOperation({ summary: 'Delete a hero slide' })
  @ApiResponse({ status: 200, description: 'Hero slide deleted successfully.' })
  @ApiStandardResponses()
  async remove(@Param('id') id: string) {
    return this.heroesService.remove(id);
  }
}
