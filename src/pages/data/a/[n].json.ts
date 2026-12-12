// مداخل علوم القرآن لكل آية في السورة: ملف لكل سورة (/data/a/2.json)، تقرؤه لوحة الآية في مثابة.
// المفتاح رقم الآية، والمداخل مرتبة على ترتيب العلوم. لا تُنقل النصوص كاملة: العنوان والخلاصة ورابط المدخل.
import { surahs, entriesByAyah, surahEntries, ayatOf, KINDS } from '../../../lib/data';
export function getStaticPaths() {
  return surahs.map((s) => ({ params: { n: String(s.n) } }));
}
const brief = (e: any) => ({
  id: e.id, kind: e.kind, k: KINDS[e.kind as keyof typeof KINDS]?.name ?? e.kind,
  title: e.title, summary: e.summary, status: e.status,
});
export function GET({ params }: { params: { n: string } }) {
  const n = Number(params.n);
  const ayat: Record<number, unknown[]> = {};
  for (const a of ayatOf(n)) {
    const l = entriesByAyah.get(a.id);
    if (l?.length) ayat[a.a] = l.map(brief);
  }
  const surah = (surahEntries.get(n) ?? []).map(brief);
  return new Response(JSON.stringify({ n, surah, ayat }), { headers: { 'Content-Type': 'application/json' } });
}
