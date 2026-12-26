import { applyDecorators, HttpCode, type HttpStatus } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import type { z } from 'zod';

/** The status of a successful answer, for the route and for the API docs at once. */
export const Answer = (status: HttpStatus, description: string, schema?: z.ZodType) =>
  applyDecorators(
    HttpCode(status),
    ApiResponse({ status, description, ...(schema && { standardSchema: schema }) }),
  );
