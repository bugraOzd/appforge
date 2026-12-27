const MASK = '[redacted]';

/**
 * Applied in this order. A lookbehind allows only one start per word, so that a long input
 * cannot make a pattern slow.
 */
const RULES: readonly (readonly [RegExp, string])[] = [
  // Credentials in a URL. Before emails, because `password@host` looks like one.
  [/:\/\/[^\s/@]+@/g, `://${MASK}@`],
  // Whole header lines, because a cookie header has several values.
  [/((?:cookie|authorization)["']?\s*[:=]\s*)[^\r\n]+/gi, `$1${MASK}`],
  // `password: "x"`, `refresh_token=x`, `"tokenHash":"x"`
  [
    /((?:password|passwd|secret|token)(?:_?hash)?["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;&}]+)/gi,
    `$1${MASK}`,
  ],
  [/\$argon2[^\s"']+/g, MASK],
  // JWTs
  [/(?<![\w-])eyJ[\w-]+\.[\w-]+\.[\w-]*/g, MASK],
  // Refresh, verification and reset tokens: 32 bytes as base64url
  [/(?<![\w-])[\w-]{43}(?![\w-])/g, MASK],
  [/(?<![\w.%+-])[\w.%+-]+@(?:[a-z\d-]+\.)+[a-z]{2,}/gi, '[email]'],
];

/**
 * Masks what looks like a secret or an email. This is a safety net for errors from libraries,
 * whose messages can contain anything. It cannot recognize every secret, or names, so code must
 * still not log them.
 */
export function redact(text: string): string {
  return RULES.reduce((result, [pattern, mask]) => result.replace(pattern, mask), text);
}
