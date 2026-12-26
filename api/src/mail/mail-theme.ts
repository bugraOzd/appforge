/**
 * The look of all mails. api/README.md says where its parts are.
 *
 * The values repeat the name and colors of the web app, because most mail programs do not know the
 * CSS that accounts.css uses. mail-theme.spec.ts fails when they differ.
 */
export const mailTheme = {
  name: 'AppForge',
  /** A PNG next to this file, twice as large as it is shown, so that it is sharp on phones. */
  logo: { file: 'logo.png', width: 32, height: 32 },
  /** Fonts that devices have. Many mail programs do not load others. */
  font: "system-ui, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  light: {
    text: '#1c2127',
    /** Behind the content */
    background: '#ffffff',
    /** Around the content */
    raised: '#f6f7f9',
    line: '#dce0e5',
    /** Links and buttons */
    accent: '#2d72d2',
    /** Text on buttons */
    'on-accent': '#ffffff',
  },
  /** Only some mail programs use these. Others show the light colors or change them on their own. */
  dark: {
    text: '#f6f7f9',
    background: '#1c2127',
    raised: '#252a31',
    line: '#383e47',
    accent: '#8abbff',
    'on-accent': '#111418',
  },
};
