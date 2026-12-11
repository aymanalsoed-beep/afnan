// يفحص ملفات المحتوى قبل البناء: صيغة JSON، والعلوم، والمواضع، والمصادر، وتكرار المعرّفات.
import fs from 'node:fs';
const Q = JSON.parse(fs.readFileSync('src/data/quran.json', 'utf8'));
const ayatCount = Object.fromEntries(Q.surahs.map((s) => [s.n, s.ayat]));
const books = JSON.parse(fs.readFileSync('content/books.json', 'utf8'));
const KINDS = ['sabab', 'makan', 'naskh', 'munasaba', 'mutashabih', 'mushkil', 'hukm', 'ijaz', 'fadl', 'asma', 'maqati', 'maqsad', 'link'];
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
  ...fs.readdirSync('content/fadail').filter((f) => f.endsWith('.json')).map((f) => `fadail/${f}`),
  ...fs.readdirSync('content/ahkam').filter((f) => f.endsWith('.json')).map((f) => `ahkam/${f}`),
  ...fs.readdirSync('content/asma').filter((f) => f.endsWith('.json')).map((f) => `asma/${f}`),
  ...fs.readdirSync('content/maqati').filter((f) => f.endsWith('.json')).map((f) => `maqati/${f}`),
];
const LEVELS = ['sahih', 'hasan', 'mukhtalaf', 'daif', 'daif_jiddan', 'mawdu', 'mawquf', 'mursal', 'nohukm'];
// درجة تثبتها عبارة المصدر نفسه (كقول السيوطي «موقوفًا» أو «من مرسل فلان» أو «فإنه موضوع»)
const SELF = { mawquf: 'موقوف', mursal: 'مرسل', mawdu: 'موضوع' };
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
    for (const x of e.names ?? []) for (const b of x.by ?? []) if (b !== 'mushaf' && !books[b]) errs.push(`${at}: مصدر الاسم «${x.name}» غير معرّف «${b}»`);
    if (e.sections) { // المقاطع متتابعة تغطي السورة كلها
      const s = e.anchors[0]?.s; let next = 1;
      for (const x of e.sections) { if (x.from !== next || x.to < x.from) errs.push(`${at}: المقطع «${x.title}» لا يتصل بما قبله (${x.from}-${x.to})`); next = x.to + 1; }
      if (next - 1 !== ayatCount[s]) errs.push(`${at}: المقاطع لا تبلغ آخر السورة`);
      if (!books[e.book]) errs.push(`${at}: مصدر المقاطع غير معرّف «${e.book}»`);
    }
    for (const v of e.evidence ?? []) if (!books[v.book]) errs.push(`${at}: مصدر غير معرّف في books.json «${v.book}»`);
    for (const v of e.evidence ?? []) if (v.role && v.role !== 'daraja') errs.push(`${at}: دور نقل غير معروف «${v.role}»`);
    if (e.kind === 'fadl' && f.startsWith('fadail/')) {
      if (!LEVELS.includes(e.daraja?.level)) errs.push(`${at}: درجة الحديث مفقودة أو غير معروفة`);
      else if (e.daraja.level !== 'nohukm' && !(e.evidence ?? []).some((v) => v.role === 'daraja' || ['bukhari', 'muslim'].includes(v.book)
        || (SELF[e.daraja.level] && v.text?.includes(SELF[e.daraja.level]))))
        errs.push(`${at}: درجة بلا حكم منسوب لمحدث ولا رواية في الصحيحين`);
    }
  }
}
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`المحتوى سليم: ${n} مدخلًا، ${Object.keys(books).length} مصدرًا.`);
