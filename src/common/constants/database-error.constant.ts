import { ErrorMapping } from '@common/interfaces/exception.interface';
import { HttpStatus } from '@nestjs/common';

export const MONGO_ERRORS: Record<string, ErrorMapping> = {
  // Duplicate key
  '11000': {
    status: HttpStatus.CONFLICT,
    message: 'A record with these details already exists.',
  },
};

export const CONNECTION_ERRORS: Record<string, ErrorMapping> = {
  ECONNREFUSED: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'Unable to connect to the database.',
  },

  ETIMEDOUT: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'Database connection timed out.',
  },

  ENOTFOUND: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'Database server could not be found.',
  },

  ECONNRESET: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'Database connection was interrupted.',
  },
};
