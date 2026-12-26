import {
  CONNECTION_ERRORS,
  MONGO_ERRORS,
} from '@common/constants/database-error.constant';
import { DatabaseError } from '@common/interfaces/exception.interface';
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {

  private readonly logger = new Logger(GlobalExceptionFilter.name);

  constructor(private readonly configService: ConfigService) { }

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let error = 'Internal Server Error';
    let source = 'INTERNAL';
    let code: string | undefined;
    let retryAfterSeconds: number | undefined;

    // Handle NestJS HTTP exceptions
    if (exception instanceof HttpException) {
      status = exception.getStatus();

      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
        error =
          status === HttpStatus.TOO_MANY_REQUESTS
            ? 'Too Many Requests'
            : exception.name;
      } else {
        const body = exceptionResponse as {
          message?: string | string[];
          error?: string;
          code?: string;
          retryAfterSeconds?: number;
        };

        message = body.message ?? exception.message;
        error =
          body.error ??
          (status === HttpStatus.TOO_MANY_REQUESTS
            ? 'Too Many Requests'
            : exception.name);
        code = body.code;
        retryAfterSeconds = body.retryAfterSeconds;
      }

      source = 'HTTP';
    }

    // Handle MongoDB and connection errors
    else {
      const databaseError = exception as DatabaseError;
      code = databaseError.code;

      if (code && MONGO_ERRORS[code]) {
        const mapped = MONGO_ERRORS[code];

        status = mapped.status;
        message = mapped.message;
        error = 'Database Error';
        source = 'DATABASE';
      } else if (code && CONNECTION_ERRORS[code]) {
        const mapped = CONNECTION_ERRORS[code];

        status = mapped.status;
        message = mapped.message;
        error = 'Database Connection Error';
        source = 'DATABASE';
      } else if (databaseError.name === 'MongoServerError' || databaseError.name === 'MongooseError') {
        status = HttpStatus.INTERNAL_SERVER_ERROR;
        message = 'A database operation failed.';
        error = 'Database Error';
        source = 'DATABASE';
      }
    }

    // Server-side logging
    const logMessage = [
      `${request.method} ${request.url}`,
      `Status: ${status}`,
      `Source: ${source}`,
      code ? `Code: ${code}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    this.logger.error(
      logMessage,
      exception instanceof Error ? exception.stack : String(exception),
    );

    const isProduction =
      this.configService.getOrThrow<string>('nodeEnv') === 'production';

    // Development-only diagnostic information
    const debug = !isProduction
      ? {
        message:
          exception instanceof Error
            ? exception.message
            : String(exception),

        stack:
          exception instanceof Error
            ? exception.stack
            : undefined,

        databaseCode: code,
      }
      : undefined;

    response.status(status).json({
      success: false,
      statusCode: status,
      error,
      message,
      source,
      ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
      ...(code && !isProduction ? { code } : {}),
      ...(debug ? { debug } : {}),
      timestamp: new Date().toISOString(),
      path: request.url,
    });

  }
}
