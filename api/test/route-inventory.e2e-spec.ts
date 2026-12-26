import { RequestMethod, type Type } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { DiscoveryModule, DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { IS_PUBLIC } from '../src/auth/auth.decorators.js';
import { APP_CONFIG, parseConfig } from '../src/config/config.js';
import { REQUIRED_PERMISSIONS, REQUIRED_ROLES } from '../src/roles/roles.decorators.js';
import { EXPECTED_ACCESS } from './support/routes.js';

it('has no route with unexpected access', async () => {
  const config = parseConfig({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://unused',
    JWT_ACCESS_SECRET: 'unused'.repeat(8),
    SMTP_HOST: 'unused',
    SMTP_PORT: '1',
    MAIL_FROM: 'unused',
  });
  const module = await Test.createTestingModule({ imports: [AppModule, DiscoveryModule] })
    .overrideProvider(APP_CONFIG)
    .useValue(config)
    .compile();
  const reflector = module.get(Reflector);
  const scanner = module.get(MetadataScanner);

  const accessOf = (handler: () => unknown, controller: Type): string => {
    const targets = [handler, controller];
    if (reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, targets)) return 'public';
    const required = [REQUIRED_PERMISSIONS, REQUIRED_ROLES]
      .flatMap((key) => reflector.getAll<(string[] | undefined)[]>(key, targets))
      .flatMap((list) => list ?? []);
    return required.join(', ') || 'session';
  };

  const actual: Record<string, string> = {};
  for (const { metatype, instance } of module.get(DiscoveryService).getControllers()) {
    const controller = metatype as Type;
    const prototype = Object.getPrototypeOf(instance) as Record<string, () => unknown>;
    for (const name of scanner.getAllMethodNames(prototype)) {
      const handler = prototype[name];
      if (!handler) continue;
      const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
      if (method === undefined) continue;
      const path = [controller, handler]
        .map((target) => Reflect.getMetadata(PATH_METADATA, target) as string)
        .filter((part) => part !== '/')
        .join('/');
      actual[`${RequestMethod[method]} /${path}`] = accessOf(handler, controller);
    }
  }
  expect(actual).toEqual(EXPECTED_ACCESS);
  await module.close();
});
