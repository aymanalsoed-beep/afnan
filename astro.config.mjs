import { defineConfig } from 'astro/config';

// BASE: مسار الموقع على الخادم. على النطاق afnan.aaas.sa وفي التشغيل المحلي يكون /.
export default defineConfig({
  site: process.env.SITE ?? 'https://afnan.aaas.sa',
  base: process.env.BASE ?? '/',
  trailingSlash: 'ignore',
  build: { format: 'directory', inlineStylesheets: 'never' },
});
