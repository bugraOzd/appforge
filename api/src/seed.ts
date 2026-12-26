import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { RedactingLogger } from './common/redacting-logger.js';
import { SeedService } from './roles/seed.service.js';

Logger.overrideLogger(new RedactingLogger());

const app = await NestFactory.createApplicationContext(AppModule);
try {
  await app.get(SeedService).run();
} finally {
  await app.close();
}
