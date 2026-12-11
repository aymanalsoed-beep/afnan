import fs from 'node:fs';
import path from 'node:path';
import { books, ar, url } from './data';

// المكتبة: نصوص كتب المصادر كاملة (content/library/<key>/)، ينزّلها scripts/fetch_books.py.
// كل صفحة لها رابط ثابت بترقيم الطبعة: /كتاب/<key>/ج<الجزء>/ص<الصفحة>/

export type LibPage = { p: string; t: string };
export type LibVolume = { v: string; n: number; first: string; last: string };
export type LibToc = { t: string; l: number; v: string; p: string };
export type LibMeta = { key: string; lib: number; name: string; info: string; volumes: LibVolume[]; toc: LibToc[]; pages: number; source: string; fetched: string };

const DIR = path.join(process.cwd(), 'content', 'library');
export const library: LibMeta[] = fs.existsSync(DIR)
  ? fs.readdirSync(DIR).filter((k) => fs.existsSync(path.join(DIR, k, 'meta.json')))
      .map((k) => JSON.parse(fs.readFileSync(path.join(DIR, k, 'meta.json'), 'utf8')) as LibMeta)
      .filter((m) => books[m.key])
      .sort((a, b) => (books[a.key].death ?? 9999) - (books[b.key].death ?? 9999))
  : [];
export const libByKey = new Map(library.map((m) => [m.key, m]));

const volCache = new Map<string, LibPage[]>();
export function volume(key: string, v: string): LibPage[] {
  const id = `${key}/${v}`;
  if (!volCache.has(id)) volCache.set(id, JSON.parse(fs.readFileSync(path.join(DIR, key, `${v}.json`), 'utf8')));
  return volCache.get(id)!;
}
/** هل الصفحة موجودة في نص الكتاب المُدخل؟ */
const pageSets = new Map<string, Set<string>>();
export function hasPage(key: string, v: string, p: string): boolean {
  const m = libByKey.get(key);
  if (!m || !m.volumes.some((x) => x.v === v)) return false;
  const id = `${key}/${v}`;
  if (!pageSets.has(id)) pageSets.set(id, new Set(volume(key, v).map((x) => x.p)));
  return pageSets.get(id)!.has(p);
}

const BASE = url.home();
export const libUrl = {
  index: () => `${BASE}كتاب/`,
  book: (key: string) => `${BASE}كتاب/${key}/`,
  page: (key: string, v: string, p: string) => `${BASE}كتاب/${key}/ج${v}/ص${p}/`,
};

/** الأرقام المشرقية إلى غربية: «ج٢/ص١٠٦» = «ج2/ص106». */
const western = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

/**
 * يحوّل موضع النقل (loc) إلى رابط صفحته في القارئ، إن كان الكتاب مُدخلًا والصفحة موجودة.
 * الصيغ: «ج2/ص106»، «ج30/ص407-408»، «ج8-ب/ص7»، «ص45» (كتاب ذو جزء واحد).
 * يضاف إليه مقطع النص (#:~:text=) فيُظلَّل النقل في المتصفحات التي تدعمه.
 */
export function locHref(key: string, loc?: string, quote?: string): string | undefined {
  const m = libByKey.get(key);
  if (!m || !loc) return;
  const x = western(loc).match(/^(?:ج\s*([^/]+?)\s*\/\s*)?ص\s*(\d+)/);
  if (!x) return;
  const v = x[1] ?? (m.volumes.length === 1 ? m.volumes[0].v : undefined);
  if (!v || !hasPage(key, v, x[2])) return;
  let h = libUrl.page(key, v, x[2]);
  const words = quote?.replace(/[«»…"]/g, ' ').trim().split(/\s+/).slice(0, 5).join(' ');
  if (words) h += `#:~:text=${encodeURIComponent(words)}`;
  return h;
}

/** نص الصفحة إلى فقرات وعناوين؛ وتُميَّز الآيات بين ﴿ ﴾. يُرجع HTML آمنًا. */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function pageHtml(t: string): string {
  // ما بعد سطر «---» حواشي المؤلف نفسه (في الكتب التي لا محقق لطبعتها)
  const [body, notes] = t.split(/\n---\n/, 2);
  const lines = (s: string) => s.split('\n').filter((l) => l.trim());
  const main = lines(body).map((l) => {
    if (l.startsWith('## ')) return `<h2 class="bk-h">${esc(l.slice(3))}</h2>`;
    return `<p>${esc(l).replace(/﴿[^﴾]*﴾/g, (q) => `<span class="bk-q">${q}</span>`)}</p>`;
  }).join('');
  if (!notes) return main;
  return main + `<aside class="bk-notes" aria-label="حواشي المؤلف">${lines(notes).map((l) => `<p>${esc(l)}</p>`).join('')}</aside>`;
}

/** صفحات الكتاب كلها بالترتيب، مع عنوان الفصل الذي تقع فيه كل صفحة. */
export function allPages(m: LibMeta) {
  const heads = new Map<string, LibToc>(); // آخر عنوان في كل صفحة
  for (const x of m.toc) heads.set(`${x.v}/${x.p}`, x);
  const out: { v: string; p: string; t: string; sec?: LibToc }[] = [];
  let sec: LibToc | undefined;
  for (const { v } of m.volumes) for (const pg of volume(m.key, v)) {
    sec = heads.get(`${v}/${pg.p}`) ?? sec;
    out.push({ v, p: pg.p, t: pg.t, sec });
  }
  return out;
}

export const volName = (m: LibMeta, v: string) => m.volumes.length === 1 ? '' : `ج${ar(v)}`;
export const locName = (m: LibMeta, v: string, p: string) => `${m.volumes.length === 1 ? '' : `ج${ar(v)}/`}ص${ar(p)}`;
