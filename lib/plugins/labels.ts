export const categories = {
  admin_tools: 'Admin Tools',
  chat: 'Chat',
  dev_tools: 'Developer Tools',
  economy: 'Economy',
  gameplay: 'Gameplay',
  games: 'Games',
  protection: 'Protection',
  role_playing: 'Role Playing',
  world_management: 'World Management',
  misc: 'Miscellaneous',
} as const;

export type Category = keyof typeof categories;

export const languageNames = { python: 'Python', cpp: 'C++' };
export const systemNames = { windows: 'Windows', linux: 'Linux' };

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
export const formatDate = (date: string) => dateFormat.format(new Date(date));
