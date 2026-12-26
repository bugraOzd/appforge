import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { z } from 'zod';
import { Public } from '../auth/auth.decorators.js';
import { Answer } from '../docs/answer.decorator.js';

const healthResponseSchema = z.strictObject({ status: z.literal('ok') });

@Controller('health')
export class HealthController {
  /** Liveness only: the process is up and serving. It does not check the database or mail. */
  @Public()
  @SkipThrottle()
  @Get()
  @ApiOperation({ summary: 'Check that the process is up. Does not check the database or mail' })
  @Answer(HttpStatus.OK, 'The API is up', healthResponseSchema)
  check(): z.infer<typeof healthResponseSchema> {
    return { status: 'ok' };
  }
}
