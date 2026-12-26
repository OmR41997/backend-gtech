import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { TrimPipe } from '@core/pipes/trim.pipe';
import { RequestMethod, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IpUtil } from '@common/utils/ip.util';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(
    new TrimPipe(),
    new ValidationPipe({ transform: true, forbidNonWhitelisted: true, whitelist: true })
  );

  const configService = app.get(ConfigService);
  const port = configService.getOrThrow<number>('port');
  const domain = configService.getOrThrow<string>('domain');
  const protocol = configService.getOrThrow<'http' | 'https'>('protocol');
  const apiPrefix = configService.getOrThrow<string>('apiPrefix').replace(/^\/+|\/+$/g, '');
  const corsOrigins = configService.getOrThrow<string>('corsOrigins');
  const swaggerEnabled = configService.getOrThrow<boolean>('swagger.enabled');
  const isWildcardCors = corsOrigins === '*';
  app.enableCors({
    origin: isWildcardCors ? '*' : corsOrigins.split(','),
    credentials: !isWildcardCors,
  });
  app.setGlobalPrefix(apiPrefix, {
    exclude: [
      { path: '/', method: RequestMethod.GET },
      { path: '/api', method: RequestMethod.GET },
      { path: '/api/v1', method: RequestMethod.GET },
      { path: 'health', method: RequestMethod.GET },
      { path: 'metrics', method: RequestMethod.GET },
      { path: 'swagger', method: RequestMethod.GET },
    ],
  });
  const baseUrl = IpUtil.getBaseUrl(domain, protocol, port);
  const url = `${baseUrl}/${apiPrefix}`;

  if (swaggerEnabled) {
    const { DocumentBuilder, SwaggerModule } = await import('@nestjs/swagger');
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Billing API')
      .setDescription('Billing API documentation')
      .setVersion('1.0.0')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
        'JWT-auth',
      )
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup(`${apiPrefix}/swagger`, app, document);
  }

  await app.listen(port);
  console.log(`Network: ${url}`);
  if (swaggerEnabled) {
    console.log(`Swagger: ${url}/swagger`);
  }
}
bootstrap().catch((error: unknown) => {
  console.error('Failed to start Template API', error);
  process.exitCode = 1;
});
