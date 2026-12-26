import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { setupApp } from './app.setup.js';
import { RedactingLogger } from './common/redacting-logger.js';
import { APP_CONFIG, type AppConfig } from './config/config.js';

// Before the application is created, so that errors at startup are masked too.
Logger.overrideLogger(new RedactingLogger());

const app = await NestFactory.create(AppModule);
setupApp(app);
await app.listen(app.get<AppConfig>(APP_CONFIG).PORT);
