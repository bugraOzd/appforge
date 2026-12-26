import { z } from 'zod';

export const APP_CONFIG = Symbol('APP_CONFIG');

/** Every secret in .env.example contains this marker, so an unedited value can be recognized. */
const PLACEHOLDER_MARKER = 'change-me';

const SECRET_KEYS = [
  // One per line, also for a login provider: its client secret.
  'DATABASE_URL',
  'JWT_ACCESS_SECRET',
  'SMTP_PASS',
  'GOOGLE_CLIENT_SECRET',
  'GITHUB_CLIENT_SECRET',
] as const;

const PAIRS = [
  // Neither works without the other.
  ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
  ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'],
  ['SMTP_USER', 'SMTP_PASS'],
] as const;

/** Refuses filler such as `aaaa…`. 32 random characters practically always have more. */
const MIN_DISTINCT_SECRET_CHARACTERS = 8;

const DEV_WEB_ORIGIN = 'http://localhost:5173';

const port = z.coerce.number().int().min(1).max(65535);
const flag = z.enum(['true', 'false']).transform((value) => value === 'true');

const configSchema = z
  .object({
    // Defaults to production so that a deployment that forgets NODE_ENV gets the strict checks.
    NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
    PORT: port.default(3000),
    // The only origin that CORS allows. Required in production, see below.
    WEB_ORIGIN: z
      .url({ protocol: /^https?$/ })
      .refine((value) => URL.canParse(value) && new URL(value).origin === value, {
        error: 'must be an origin without a path, for example https://app.example.com',
      })
      .optional(),
    // How many proxies in front of the API add to X-Forwarded-For. With 0, the header is ignored.
    // A number that is too high lets clients choose their own IP.
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    JWT_ACCESS_SECRET: z.string().min(32),
    COOKIE_SECURE: flag.default(true),
    SMTP_HOST: z.string(),
    SMTP_PORT: port,
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    MAIL_FROM: z.string(),
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    GITHUB_CLIENT_ID: z.string().optional(),
    GITHUB_CLIENT_SECRET: z.string().optional(),
    REQUIRE_EMAIL_VERIFICATION: flag.default(true),
    // The docs at /api/docs. On by default, except in production.
    API_DOCS_ENABLED: flag.optional(),
    // Emails are stored lowercased.
    SEED_ADMIN_EMAIL: z.string().trim().toLowerCase().pipe(z.email()).optional(),
  })
  .superRefine((config, ctx) => {
    const reject = (key: string, message: string) => {
      ctx.addIssue({ code: 'custom', path: [key], message });
    };

    for (const [id, secret] of PAIRS) {
      if (Boolean(config[id]) !== Boolean(config[secret])) {
        reject(config[id] ? secret : id, `${id} and ${secret} must be set together`);
      }
    }

    if (config.NODE_ENV !== 'production') return;

    for (const key of SECRET_KEYS) {
      if (config[key]?.toLowerCase().includes(PLACEHOLDER_MARKER)) {
        reject(key, 'still contains the placeholder from .env.example');
      }
    }
    if (!config.COOKIE_SECURE) {
      reject('COOKIE_SECURE', 'must be true in production');
    }
    if (!config.WEB_ORIGIN) {
      reject('WEB_ORIGIN', 'is required in production');
    } else if (!config.WEB_ORIGIN.startsWith('https://')) {
      reject('WEB_ORIGIN', 'must use https in production');
    }
    if (new Set(config.JWT_ACCESS_SECRET).size < MIN_DISTINCT_SECRET_CHARACTERS) {
      reject('JWT_ACCESS_SECRET', 'repeats too few characters, use a random value');
    }
  })
  .transform((config) => ({
    ...config,
    WEB_ORIGIN: config.WEB_ORIGIN ?? DEV_WEB_ORIGIN,
    API_DOCS_ENABLED: config.API_DOCS_ENABLED ?? config.NODE_ENV !== 'production',
  }));

export type AppConfig = Readonly<z.infer<typeof configSchema>>;

/**
 * Validates raw environment variables. Throws one error that lists every problem by variable
 * name. Values are never included, because they can be secrets.
 */
export function parseConfig(env: Record<string, string | undefined>): AppConfig {
  // `KEY=` in an env file arrives as an empty string and means "not set".
  const present = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ''));
  const result = configSchema.safeParse(present);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `  - ${issue.path.join('.')}: ${issue.message}`,
    );
    throw new Error(`Invalid configuration:\n${problems.join('\n')}`);
  }
  return Object.freeze(result.data);
}
