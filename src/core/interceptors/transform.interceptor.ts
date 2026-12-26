import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { ResponseEnvelope } from '@common/interfaces/response-format.interface';
import {
  formatTimestampsInValue,
  resolveTimestampOptions,
} from '@common/utils/timestamp.util';
import { map, Observable } from 'rxjs';

@Injectable()
export class TransformInterceptor<T>
  implements NestInterceptor<T | ResponseEnvelope<T>, unknown>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler<T | ResponseEnvelope<T>>,
  ): Observable<unknown> {
    const request =
      typeof context?.switchToHttp === 'function'
        ? context.switchToHttp()?.getRequest<{ query?: unknown }>()
        : undefined;
    const timestampOptions = resolveTimestampOptions(request?.query);

    return next.handle().pipe(
      map((result) => {
        if (isStandardResponse(result)) {
          return formatTimestampsInValue(result, timestampOptions);
        }

        if (isResponseEnvelope<T>(result)) {
          const envelope = Object.hasOwn(result, 'meta')
            ? { data: result.data, meta: result.meta }
            : { data: result.data };
          return formatTimestampsInValue(envelope, timestampOptions);
        }

        return formatTimestampsInValue({ data: result }, timestampOptions);
      }),
    );
  }
}

function isStandardResponse(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;

  return (
    'status' in value &&
    'success' in value &&
    'message' in value &&
    'timestamp' in value &&
    ('data' in value || 'user' in value || 'error' in value)
  );
}

function isResponseEnvelope<T>(value: unknown): value is ResponseEnvelope<T> {
  if (typeof value !== 'object' || value === null || !Object.hasOwn(value, 'data')) {
    return false;
  }

  const keys = Object.keys(value);
  return keys.every((key) => key === 'data' || key === 'meta');
}
