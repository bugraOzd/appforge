import { readFileSync } from 'node:fs';
import type { MailImage, MailMessage } from './mail-provider.js';
import { mailTheme } from './mail-theme.js';

interface MailLink {
  type: 'button' | 'link';
  label: string;
  url: string;
}

export interface MailContent {
  /** Also the heading of the HTML version. */
  subject: string;
  /** From top to bottom. A text is a paragraph. */
  body: (string | MailLink)[];
}

/** For the one thing that the mail asks for. */
export const button = (label: string, url: string): MailLink => ({ type: 'button', label, url });

/** A link in a line of its own. */
export const link = (label: string, url: string): MailLink => ({ type: 'link', label, url });

const { name, font, light, dark, logo } = mailTheme;

/** Part of the mail, because mail programs often block images from the web. */
const LOGO: MailImage = {
  cid: 'logo',
  filename: logo.file,
  contentType: 'image/png',
  content: readFileSync(new URL(logo.file, import.meta.url)),
};

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ENTITIES[char] ?? char);

/** Builds the text and HTML versions. Everything is escaped here, so no caller can forget it. */
export function renderMail(to: string, { subject, body }: MailContent): MailMessage {
  const text = body.map((part) =>
    typeof part === 'string' ? part : `${part.label}:\n${part.url}`,
  );
  return {
    to,
    subject,
    text: `${text.join('\n\n')}\n`,
    html: layout(escapeHtml(subject), body.map(renderPart).join('\n')),
    images: [LOGO],
  };
}

function renderPart(part: string | MailLink): string {
  if (typeof part === 'string') return `<p style="margin: 0 0 16px">${escapeHtml(part)}</p>`;
  const url = escapeHtml(part.url);
  const label = escapeHtml(part.label);
  if (part.type === 'link') {
    return `<p style="margin: 0 0 16px"><a class="accent" href="${url}" style="color: ${light.accent}">${label}</a></p>`;
  }
  // Outlook for Windows ignores the padding of links and uses mso-padding-alt.
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 8px 0 24px">
<tr><td class="button" bgcolor="${light.accent}" style="background-color: ${light.accent}; border-radius: 6px; mso-padding-alt: 12px 24px"><a class="on-accent" href="${url}" style="display: inline-block; padding: 12px 24px; color: ${light['on-accent']}; font-weight: 600; text-decoration: none">${label}</a></td></tr>
</table>`;
}

/**
 * Tables and style attributes, because Outlook for Windows and Gmail ignore much of what browsers
 * know. The style element is only for dark mode. Expects values that are escaped.
 */
function layout(title: string, content: string): string {
  const fontStyle = `font-family: ${escapeHtml(font)}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light dark">
<title>${title}</title>
<style>
:root { color-scheme: light dark; }
@media (prefers-color-scheme: dark) {
.raised { background-color: ${dark.raised} !important; }
.card { background-color: ${dark.background} !important; border-color: ${dark.line} !important; }
.text { color: ${dark.text} !important; }
.accent { color: ${dark.accent} !important; }
.button { background-color: ${dark.accent} !important; }
.on-accent { color: ${dark['on-accent']} !important; }
}
</style>
</head>
<body class="raised" style="margin: 0; padding: 0; background-color: ${light.raised}">
<table role="presentation" class="raised" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${light.raised}" style="background-color: ${light.raised}">
<tr><td align="center" style="padding: 32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 560px">
<tr><td class="text" align="left" style="padding: 0 0 16px; ${fontStyle}; font-size: 18px; font-weight: 600; color: ${light.text}"><img src="cid:${LOGO.cid}" alt="" width="${String(logo.width)}" height="${String(logo.height)}" style="width: ${String(logo.width)}px; height: ${String(logo.height)}px; vertical-align: middle; border: 0">&nbsp; ${escapeHtml(name)}</td></tr>
<tr><td class="card text" align="left" bgcolor="${light.background}" style="padding: 32px 32px 16px; background-color: ${light.background}; border: 1px solid ${light.line}; border-radius: 8px; ${fontStyle}; font-size: 16px; line-height: 1.5; color: ${light.text}">
<h1 style="margin: 0 0 16px; font-size: 22px; line-height: 1.3">${title}</h1>
${content}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}
