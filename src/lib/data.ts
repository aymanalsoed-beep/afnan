import fs from 'node:fs';
import path from 'node:path';

// طبقة البيانات: تقرأ نص المصحف (src/data/quran.json) والمحتوى العلمي (content/)
// وتبني الفهارس وقت البناء. حين تنتقل البيانات إلى قاعدة «مثابة» (مخطط afnan)
// تُستبدل هذه الدوال باستعلامات، وتبقى الصفحات كما هي.

export type Surah = { n: number; name: string; type: string; ayat: number; bismillah?: string | null };
export type Ayah = { id: string; s: number; a: number; t: string; h?: number };
export type Book = { title: string; lib?: number; author: string; death?: number; kind?: string; alt?: string; tahqiq?: string; note?: string; cite?: string };
export type Anchor = { s: number; a?: number; to?: number; role?: string; note?: string };
export type Evidence = { book: string; loc?: string; text?: string; speaker?: string; note?: string; verified?: boolean; role?: 'daraja' };
// درجة الحديث في الفضائل: خلاصة أحكام المحدثين المنقولة في النقول ذات role:'daraja'
export type Daraja = { level: 'sahih' | 'hasan' | 'mukhtalaf' | 'daif' | 'daif_jiddan' | 'mawdu' | 'mawquf' | 'mursal' | 'nohukm'; label: string };
export type Qawl = { text: string; by?: string; rajih?: boolean };
export type Entry = {
  id: string; kind: Kind; title: string; summary?: string; body?: string; status: 'draft' | 'reviewed';
  anchors: Anchor[]; aqwal?: Qawl[]; evidence?: Evidence[];
  [extra: string]: unknown;
};
export type SurahInfo = { names?: string[]; maqasid?: string[] };

// العلوم: ترتيبها هنا هو ترتيب ظهورها في صفحة الآية. الرموز نفسها في مخطط القاعدة (afnan.entry_kind).
export const KINDS = {
  sabab: { name: 'أسباب النزول', color: '#C2793A' },
  makan: { name: 'المكي والمدني', color: '#3A7CA5' },
  naskh: { name: 'الناسخ والمنسوخ', color: '#B5485D' },
  munasaba: { name: 'المناسبات', color: '#4F8A3C' },
  mutashabih: { name: 'المتشابه اللفظي', color: '#7A5CB0' },
  mushkil: { name: 'مشكل القرآن', color: '#A0762A' },
  hukm: { name: 'آيات الأحكام', color: '#5B6B7A' },
  ijaz: { name: 'الإعجاز', color: '#2F6F8F' },
  fadl: { name: 'الفضائل', color: '#2F8F83' },
  asma: { name: 'أسماء السور', color: '#3F7F6B' },
  maqati: { name: 'مقاطع السورة', color: '#5B7F3F' },
  maqsad: { name: 'المقاصد', color: '#6B8E23' },
  link: { name: 'روابط بين الآيات', color: '#8A5A44' },
} as const;
export type Kind = keyof typeof KINDS;

export const ROLES: Record<string, string> = {
  nasikh: 'الناسخة', mansukh: 'المنسوخة', from: 'طرف', to: 'طرف', member: 'موضع', dalil: 'دليل', main: 'الموضع', mushkil: 'موضع الإشكال', muarid: 'يوهم معارضتها',
};

const ROOT = process.cwd();
const Q = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/quran.json'), 'utf8')) as {
  surahs: Surah[]; ayat: Record<string, { t: string; h?: number }>;
};
export const surahs = Q.surahs;
export const surahByNum = new Map(surahs.map((s) => [s.n, s]));
export const ayat: Ayah[] = Object.entries(Q.ayat).map(([id, a]) => {
  const [s, n] = id.split(':').map(Number);
  return { id, s, a: n, ...a };
});
export const ayahById = new Map(ayat.map((a) => [a.id, a]));
export const ayatOf = (s: number) => ayat.filter((a) => a.s === s);

const CONTENT = path.join(ROOT, 'content');
const readJson = (p: string) => JSON.parse(fs.readFileSync(path.join(CONTENT, p), 'utf8'));
export const books = readJson('books.json') as Record<string, Book>;
export const surahInfo = readJson('surahs/index.json') as Record<string, SurahInfo>;
export const entries: Entry[] = fs.readdirSync(path.join(CONTENT, 'entries'))
  .filter((f) => f.endsWith('.json')).sort()
  .flatMap((f) => readJson(`entries/${f}`) as Entry[])
  // مقاصد السور: ملف لكل سورة (content/maqasid/NNN.json) فيه مدخل واحد بنقول مصادره
  .concat(fs.readdirSync(path.join(CONTENT, 'maqasid')).filter((f) => f.endsWith('.json')).sort()
    .map((f) => readJson(`maqasid/${f}`) as Entry))
  // تناسب السور: ملف لكل سورة (content/munasabat/NNN.json) فيه مناسبتها لما قبلها بنقول مصادرها
  .concat(fs.readdirSync(path.join(CONTENT, 'munasabat')).filter((f) => f.endsWith('.json')).sort()
    .map((f) => readJson(`munasabat/${f}`) as Entry))
  // أسباب النزول: ملف لكل سورة (content/asbab/NNN.json) فيه مصفوفة أسبابها، كل سبب بنقوله ودرجته
  .concat(fs.readdirSync(path.join(CONTENT, 'asbab')).filter((f) => f.endsWith('.json')).sort()
    .flatMap((f) => readJson(`asbab/${f}`) as Entry[]))
  // المتشابه اللفظي: ملف لكل سورة (content/mutashabih/NNN.json) فيه مسائلها مرتبة على المصدر
  .concat(fs.readdirSync(path.join(CONTENT, 'mutashabih')).filter((f) => f.endsWith('.json')).sort()
    .flatMap((f) => readJson(`mutashabih/${f}`) as Entry[]))
  // المكي والمدني: ملف لكل سورة (content/makan/NNN.json) فيه حكم السورة وترتيب نزولها، ثم الآيات المستثناة منها
  .concat(fs.readdirSync(path.join(CONTENT, 'makan')).filter((f) => f.endsWith('.json')).sort()
    .flatMap((f) => readJson(`makan/${f}`) as Entry[]))
  // الناسخ والمنسوخ: ملف لكل سورة (content/naskh/NNN.json) فيه الآيات التي ادُّعي عليها النسخ، بالأقوال ونقول مصادرها
  .concat(fs.readdirSync(path.join(CONTENT, 'naskh')).filter((f) => f.endsWith('.json')).sort()
    .flatMap((f) => readJson(`naskh/${f}`) as Entry[]))
  // الفضائل: ملف لكل سورة (content/fadail/NNN.json) فيه مصفوفة مداخل بدرجة كل حديث وأحكام المحدثين عليه
  .concat(fs.readdirSync(path.join(CONTENT, 'fadail')).filter((f) => f.endsWith('.json')).sort()
    .flatMap((f) => readJson(`fadail/${f}`) as Entry[]))
  // مشكل القرآن وموهم التعارض: ملف لكل سورة (content/mushkil/NNN.json) فيه مسائلها، وكل مسألة تربط الآية بالآيات التي يوهم ظاهرها معارضتها
  .concat(fs.readdirSync(path.join(CONTENT, 'mushkil')).filter((f) => f.endsWith('.json')).sort()
    .flatMap((f) => readJson(`mushkil/${f}`) as Entry[]))
  // آيات الأحكام: ملف لكل سورة (content/ahkam/NNN.json) فيه كل آية عدّها ابن العربي في الأحكام، والمسائل المفصلة بأقوال المذاهب ونقولها
  .concat(fs.readdirSync(path.join(CONTENT, 'ahkam')).filter((f) => f.endsWith('.json')).sort()
    .flatMap((f) => readJson(`ahkam/${f}`) as Entry[]))
  // أسماء السور: ملف لكل سورة (content/asma/NNN.json) فيه أسماؤها ومن سمّاها بها، بنقول مصادرها
  .concat(fs.readdirSync(path.join(CONTENT, 'asma')).filter((f) => f.endsWith('.json')).sort()
    .map((f) => readJson(`asma/${f}`) as Entry))
  // مقاطع السور: ملف لكل سورة (content/maqati/NNN.json) فيه مقاطعها الموضوعية بعناوينها ومداها من التفسير المنير
  .concat(fs.readdirSync(path.join(CONTENT, 'maqati')).filter((f) => f.endsWith('.json')).sort()
    .map((f) => readJson(`maqati/${f}`) as Entry));
export const entryById = new Map(entries.map((e) => [e.id, e]));

/** كل الآيات التي يغطيها الموضع. موضع بلا آية = السورة كلها. */
export function anchorAyat(x: Anchor): string[] {
  const s = surahByNum.get(x.s);
  if (!s) return [];
  const from = x.a ?? 1, to = x.to ?? x.a ?? s.ayat;
  return Array.from({ length: to - from + 1 }, (_, i) => `${x.s}:${from + i}`);
}
export const isSurahAnchor = (x: Anchor) => x.a == null;

// الفهارس: مداخل كل آية، ومداخل كل سورة (على مستوى السورة كلها)
export const entriesByAyah = new Map<string, Entry[]>();
export const surahEntries = new Map<number, Entry[]>();
for (const e of entries) {
  for (const x of e.anchors) {
    if (isSurahAnchor(x)) {
      const l = surahEntries.get(x.s) ?? [];
      if (!l.includes(e)) l.push(e);
      surahEntries.set(x.s, l);
      continue;
    }
    for (const id of anchorAyat(x)) {
      const l = entriesByAyah.get(id) ?? [];
      if (!l.includes(e)) l.push(e);
      entriesByAyah.set(id, l);
    }
  }
}
const order = Object.keys(KINDS);
const byKind = (a: Entry, b: Entry) => order.indexOf(a.kind) - order.indexOf(b.kind);
for (const l of entriesByAyah.values()) l.sort(byKind);
for (const l of surahEntries.values()) l.sort(byKind);

/** عدد المداخل في كل سورة (على آياتها أو عليها كلها). */
export function surahCount(n: number): number {
  const set = new Set(surahEntries.get(n) ?? []);
  for (const a of ayatOf(n)) for (const e of entriesByAyah.get(a.id) ?? []) set.add(e);
  return set.size;
}

export type Link = { to: string; kind: Kind; entry: Entry; role?: string; note?: string };
/** روابط الآية: كل مدخل له أكثر من موضع يصل الآية بالمواضع الأخرى. */
export function linksOf(id: string): Link[] {
  const out: Link[] = [];
  for (const e of entriesByAyah.get(id) ?? []) {
    const mine = e.anchors.find((x) => !isSurahAnchor(x) && anchorAyat(x).includes(id));
    for (const x of e.anchors) {
      if (x === mine || isSurahAnchor(x)) continue;
      const to = `${x.s}:${x.a}${x.to ? '-' + x.to : ''}`;
      if (to === id || out.some((l) => l.to === to && l.entry === e)) continue;
      out.push({ to, kind: e.kind, entry: e, role: x.role, note: x.note });
    }
  }
  return out;
}

const BASE = (import.meta.env.BASE_URL ?? '/').replace(/\/?$/, '/');
export const url = {
  home: () => BASE,
  surah: (n: number) => `${BASE}سورة/${n}/`,
  ayah: (s: number, a: number) => `${BASE}سورة/${s}/#a${a}`,
  kind: (k: string) => `${BASE}علم/${k}/`,
  page: (p: string) => `${BASE}${p}/`,
  asset: (p: string) => `${BASE}${p}`,
};
export const ar = (n: number | string) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
export const refName = (id: string) => {
  const [s, a] = id.split(':');
  return `${surahByNum.get(+s)?.name ?? s} ${ar(a.replace('-', '–'))}`;
};
export const ayahText = (id: string) => ayahById.get(id.split('-')[0])?.t ?? '';
export const bookLabel = (b: string) => books[b]?.title ?? b;
