import { applyDecorators } from '@nestjs/common';
import {
    ApiBadRequestResponse,
    ApiUnauthorizedResponse,
    ApiForbiddenResponse,
    ApiNotFoundResponse,
    ApiInternalServerErrorResponse,
} from '@nestjs/swagger';

export function ApiStandardResponses() {
    return applyDecorators(
        ApiBadRequestResponse({ description: 'Bad Request.' }),
        ApiUnauthorizedResponse({ description: 'Unauthorized.' }),
        ApiForbiddenResponse({ description: 'Forbidden.' }),
        ApiNotFoundResponse({ description: 'Resource not found.' }),
        ApiInternalServerErrorResponse({
            description: 'Internal Server Error.',
        }),
    );
}