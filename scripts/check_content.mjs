// يفحص ملفات المحتوى قبل البناء: صيغة JSON، والعلوم، والمواضع، والمصادر، وتكرار المعرّفات.
import fs from 'node:fs';
const Q = JSON.parse(fs.readFileSync('src/data/quran.json', 'utf8'));
const ayatCount = Object.fromEntries(Q.surahs.map((s) => [s.n, s.ayat]));
const books = JSON.parse(fs.readFileSync('content/books.json', 'utf8'));
const KINDS = ['sabab', 'makan', 'naskh', 'munasaba', 'mutashabih', 'mushkil', 'hukm', 'ijaz', 'fadl', 'maqsad', 'link'];
const ROLES = ['main', 'nasikh', 'mansukh', 'from', 'to', 'member', 'dalil'];
const errs = [], ids = new Set();
let n = 0;
const files = [
  ...fs.readdirSync('content/entries').filter((f) => f.endsWith('.json')).map((f) => `entries/${f}`),
  ...fs.readdirSync('content/maqasid').filter((f) => f.endsWith('.json')).map((f) => `maqasid/${f}`),
  ...fs.readdirSync('content/munasabat').filter((f) => f.endsWith('.json')).map((f) => `munasabat/${f}`),
  ...fs.readdirSync('content/asbab').filter((f) => f.endsWith('.json')).map((f) => `asbab/${f}`),
  ...fs.readdirSync('content/mutashabih').filter((f) => f.endsWith('.json')).map((f) => `mutashabih/${f}`),
  ...fs.readdirSync('content/makan').filter((f) => f.endsWith('.json')).map((f) => `makan/${f}`),
  ...fs.readdirSync('content/naskh').filter((f) => f.endsWith('.json')).map((f) => `naskh/${f}`),
];
for (const f of files) {
  let list;
  try { list = JSON.parse(fs.readFileSync(`content/${f}`, 'utf8')); } catch (e) { errs.push(`${f}: JSON غير صالح (${e.message})`); continue; }
  if (!Array.isArray(list)) list = [list]; // ملف المقاصد مدخل واحد
  for (const e of list) {
    n++;
    const at = `${f} › ${e.id ?? '؟'}`;
    if (!e.id) errs.push(`${at}: لا معرّف`);
    else if (ids.has(e.id)) errs.push(`${at}: معرّف مكرر`); else ids.add(e.id);
    if (!KINDS.includes(e.kind)) errs.push(`${at}: علم غير معروف «${e.kind}»`);
    if (!e.title) errs.push(`${at}: لا عنوان`);
    if (!['draft', 'reviewed'].includes(e.status)) errs.push(`${at}: الحالة draft أو reviewed`);
    if (!e.anchors?.length) errs.push(`${at}: لا مواضع`);
    for (const x of e.anchors ?? []) {
      if (!ayatCount[x.s]) errs.push(`${at}: سورة غير موجودة ${x.s}`);
      else for (const a of [x.a, x.to].filter((v) => v != null)) if (a < 1 || a > ayatCount[x.s]) errs.push(`${at}: الآية ${x.s}:${a} خارج السورة`);
      if (x.role && !ROLES.includes(x.role)) errs.push(`${at}: دور غير معروف «${x.role}»`);
    }
    for (const v of e.evidence ?? []) {
      if (!books[v.book]) errs.push(`${at}: مصدر غير معرّف في books.json «${v.book}»`);
      if (v.role && v.role !== 'daraja') errs.push(`${at}: دور نقل غير معروف «${v.role}»`);
    }
    if (e.kind === 'sabab' && e.sigha && !['sarih', 'muhtamil'].includes(e.sigha)) errs.push(`${at}: الصيغة sarih أو muhtamil`);
    if (e.kind === 'naskh' && e.verdict && !['muhkam', 'mansukh', 'takhsis', 'muhtamal'].includes(e.verdict)) errs.push(`${at}: الحكم muhkam أو mansukh أو takhsis أو muhtamal`);
    for (const v of e.evidence ?? []) if (!books[v.book]) errs.push(`${at}: مصدر غير معرّف في books.json «${v.book}»`);
  }
}
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`المحتوى سليم: ${n} مدخلًا، ${Object.keys(books).length} مصدرًا.`);
