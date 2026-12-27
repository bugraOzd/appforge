import { describe, expect, it } from 'vitest';
import { mailTheme } from './mail-theme.js';
import { button, link, renderMail } from './render-mail.js';

describe('renderMail', () => {
  it('escapes every value in the HTML version only', () => {
    const hostile = `<b>"Tom" & 'Jo'</b>`;
    const escaped = '&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jo&#39;&lt;/b&gt;';
    const url = 'https://app.example.com/?a="b"';
    const mail = renderMail('to@example.com', {
      subject: hostile,
      body: [hostile, button(hostile, url), link(hostile, url)],
    });
    // The subject is the title and the heading.
    expect(mail.html.split(escaped)).toHaveLength(6);
    expect(mail.html).not.toContain('<b>');
    expect(mail.html.split('href="https://app.example.com/?a=&quot;b&quot;"')).toHaveLength(3);
    expect(mail.html).not.toContain('?a="b"');
    expect(mail.text.split(hostile)).toHaveLength(4);
  });

  it('keeps the order in both versions', () => {
    const { text, html } = renderMail('to@example.com', {
      subject: 'Subject',
      body: ['First', button('Second', 'https://a.example'), 'Third'],
    });
    expect(text).toBe('First\n\nSecond:\nhttps://a.example\n\nThird\n');
    expect(html).toMatch(/First[^]+Second[^]+Third/);
  });

  it('shows the name and the logo, and loads nothing from the web', () => {
    const { html, images } = renderMail('to@example.com', { subject: 'Subject', body: ['Text'] });
    expect(html).toContain(mailTheme.name);
    expect(images).toHaveLength(1);
    expect(html).toContain(`src="cid:${images[0]?.cid ?? '-'}"`);
    expect(images[0]?.content.subarray(1, 4).toString()).toBe('PNG');
    expect(html).not.toMatch(/https?:|url\(/);
  });
});
