import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { HealthResponse } from '@common/interfaces/health.interface';
import type { ServerMetricsResponse } from '@common/interfaces/metrics.interface';
import { AppService } from './app.service';

@ApiTags('Health')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) { }

  @Get(['/', 'health', 'api', 'api/v1'])
  @ApiOperation({ summary: 'Check API health status' })
  @ApiResponse({
    status: 200,
    description: 'The API is healthy.',
  })
  getHealth(): HealthResponse {
    return this.appService.getHealth();
  }

  @Get('metrics')
  @ApiOperation({
    summary:
      'Check server metrics, memory usage, app requirements, headroom status, and warnings (cached briefly for frequent polling)',
  })
  @ApiResponse({
    status: 200,
    description:
      'Server metrics, app requirements, headroom status, and snapshot metadata retrieved successfully.',
  })
  getMetrics(): Promise<ServerMetricsResponse> {
    return this.appService.getMetrics();
  }
}
