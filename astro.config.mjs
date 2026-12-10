import { defineConfig } from 'astro/config';

// BASE: مسار الموقع على الخادم. على GitHub Pages يكون /afnan/، ومحليًا /.
export default defineConfig({
  site: process.env.SITE ?? 'https://aymanalsoed-beep.github.io',
  base: process.env.BASE ?? '/',
  trailingSlash: 'ignore',
  build: { format: 'directory', inlineStylesheets: 'never' },
});
