import { ArgumentMetadata, Injectable, PipeTransform } from '@nestjs/common';
import { shouldSkipTrim, trimValue } from '@common/utils/trim.util';

@Injectable()
export class TrimPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    // Only process HTTP request data
    if (!['body', 'query', 'param'].includes(metadata.type)) {
      return value;
    }

    // Handle top-level sensitive parameters
    if (metadata.data && shouldSkipTrim(metadata.data)) {
      return value;
    }

    return trimValue(value);
  }
}
