export const categories = {
  admin: 'Administration',
  chat: 'Chat',
  developer: 'Developer tools',
  gameplay: 'Gameplay',
  integration: 'Integrations',
  minigames: 'Minigames',
  networking: 'Networking',
  performance: 'Performance',
  ui: 'Menus',
  world: 'Worlds',
} as const;

export type Category = keyof typeof categories;

export const languageNames = { python: 'Python', cpp: 'C++' };
export const systemNames = { windows: 'Windows', linux: 'Linux' };

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
export const formatDate = (date: string) => dateFormat.format(new Date(date));
