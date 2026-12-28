import path from 'node:path';
import config from '../wrangler.json' with { type: 'json' };

export const repository = 'https://github.com/EndstoneMC/endstone.git';
export const site = path.join(import.meta.dirname, '..', config.assets.directory);
