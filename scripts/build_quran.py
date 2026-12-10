"""يبني src/data/quran.json لأفنان: نص كل آية بخط المجمع (حفص، الإصدار 30) وبيانات السور.
المصدر: ملف quran.json في مستودع «فسر» (المبني بدوره من مرقوم وQUL)، فالنص واحد في مواقع مثابة.
الاستعمال: python3 scripts/build_quran.py <مسار fasr/src/data/quran.json>
"""
import json, sys
src = json.load(open(sys.argv[1], encoding='utf-8'))
fix = {3: 'آل عمران'}
surahs = [{**s, 'name': fix.get(s['n'], s['name'])} for s in src['surahs']]
W = src['words']
ayat = {}
for aid, a in src['ayat'].items():
    ayat[aid] = {'t': ' '.join(W[w]['t'] for w in a['words'])}
    if a.get('hizb'): ayat[aid]['h'] = 1
json.dump({'surahs': surahs, 'ayat': ayat}, open('src/data/quran.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(surahs), len(ayat))
