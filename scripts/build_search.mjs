// يبني فهرس البحث في نصوص المكتبة (dist/pagefind/) بعد بناء الموقع.
// يُفهرس النص من content/library مباشرة بعد تطبيعه (بلا تشكيل، وبتوحيد الهمزات والألف المقصورة والتاء المربوطة)
// فيجد الباحث «الصلاة» في «الصَّلَاةَ»، ويطبّع مربع البحث سؤاله بالطريقة نفسها (src/components/LibSearch.astro).
import fs from 'node:fs';
import path from 'node:path';
import * as pagefind from 'pagefind';

const BASE = (process.env.BASE ?? '/').replace(/\/?$/, '/');
const LIB = 'content/library';
const books = JSON.parse(fs.readFileSync('content/books.json', 'utf8'));
const norm = (s) => s.replace(/[ً-ٰٟۖ-ۭـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
// الواو والفاء والباء والكاف المتصلة بـ«ال» تُفصل في المفهرس وحده، فيجد الباحث «المقصود» في «والمقصود».
const split = (s) => s.replace(/(^|[\s(«"])([وفبك])(ال)/g, '$1$2 $3');
const ar = (s) => String(s).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

const keys = fs.existsSync(LIB) ? fs.readdirSync(LIB).filter((k) => fs.existsSync(path.join(LIB, k, 'meta.json')) && books[k]) : [];
if (!keys.length) { console.log('لا كتب في المكتبة: لا فهرس بحث.'); process.exit(0); }

const { index } = await pagefind.createIndex({ forceLanguage: 'ar' });
let n = 0;
for (const k of keys) {
  const m = JSON.parse(fs.readFileSync(path.join(LIB, k, 'meta.json'), 'utf8'));
  const one = m.volumes.length === 1;
  for (const { v } of m.volumes) {
    for (const pg of JSON.parse(fs.readFileSync(path.join(LIB, k, `${v}.json`), 'utf8'))) {
      const where = `${one ? '' : `ج${ar(v)}/`}ص${ar(pg.p)}`;
      const { errors } = await index.addCustomRecord({
        url: `${BASE}كتاب/${k}/ج${v}/ص${pg.p}/`,
        content: split(norm(pg.t.replace(/^## /gm, ''))),
        language: 'ar',
        meta: { title: `${books[k].title} · ${where}` },
        filters: { book: [k] },
      });
      if (errors.length) throw new Error(errors.join('\n'));
      n++;
    }
  }
}
await index.writeFiles({ outputPath: 'dist/pagefind' });
await pagefind.close();
console.log(`فهرس البحث: ${n} صفحة من ${keys.length} كتب.`);
