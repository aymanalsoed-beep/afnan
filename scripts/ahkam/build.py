# يبني content/ahkam/SSS.json من فهرس ابن العربي (c*.py) ومسائل المذاهب (h*.py)
# تشغيل: python3 scripts/ahkam/build.py
import json, glob, os, re, sys, importlib.util
D = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(D))
sys.path.insert(0, D)
from match import find, load as loadc
from tools import load as loadh, vok, key
Q = json.load(open(f'{ROOT}/src/data/quran.json'))
N = {s['n']: s['name'] for s in Q['surahs']}
# ترقيم ابن العربي ط العلمية: page_id → ج/ص (حدود الأجزاء من الخزانة: ١–٦٥٢، ٦٥٣–١٢٦٣، ١٢٦٤–١٨٩٠، ١٨٩١–)
def ia_loc(pid):
    for start, vol in ((1891, 4), (1264, 3), (653, 2), (1, 1)):
        if pid >= start: return f'ج{vol}/ص{pid - start + 3}'
OK = vok()
def ev(b, l, sp, t):
    return {'book': b, 'loc': l, 'speaker': sp, 'text': t, 'verified': key(b, l, t) in OK}
out = {}  # s -> list
ids = set()
def mkid(s, a):
    base = f'hukm-{s}' + (f'-{a}' if a else ''); i, n = base, 2
    while i in ids: i = f'{base}-{n}'; n += 1
    ids.add(i); return i
# ١) مسائل المذاهب
detail = {}
for p in sorted(glob.glob(f'{D}/h*.py')):
    s = int(re.search(r'h(\d+)', os.path.basename(p)).group(1))
    for e in loadh(p):
        a, to = e['a'], e.get('to')
        x = {'id': mkid(s, a), 'kind': 'hukm', 'title': e['title'], 'status': 'draft', 'summary': e['summary'],
             'anchors': [dict(s=s, a=a, **({'to': to} if to else {}))],
             'aqwal': [{'text': t, 'by': by} for by, t in e.get('aqwal', [])],
             'evidence': [ev(*v) for v in e['ev']]}
        out.setdefault(s, []).append(x); detail[(s, a)] = x
# ٢) فهرس ابن العربي: كل آية عدّها في الأحكام
n_census = 0
for p in sorted(glob.glob(f'{D}/c*.py')):
    last = {}
    for s, pid, frag in loadc(p):
        parts = frag.split('|'); a = to = None
        if parts[0] == '*' or re.match(r'^\d+:\d+$', parts[0]):
            pass
        else:
            m = re.match(r'^#(\d+) (.*)', parts[0])
            a = int(m.group(1)) if m else find(s, parts[0], last.get(s, 0))[0]
            if len(parts) > 1: to = find(s, parts[-1], a)[0]
            last[s] = a
        n_census += 1
        cite = {'book': 'ibnarabi', 'loc': ia_loc(pid), 'note': 'عدّها ابن العربي من آيات الأحكام، وفصّل مسائلها في هذا الموضع.'}
        hit = detail.get((s, a))
        if hit:
            if not any(v.get('book') == 'ibnarabi' and v.get('note') for v in hit['evidence']): hit['evidence'].append(cite)
            continue
        label = frag.split('|')[0].lstrip('#0123456789 ')
        if parts[0] == '*': title = f'سورة {N[s]}'
        elif re.match(r'^\d+:\d+$', parts[0]):
            s2, a2 = map(int, parts[0].split(':')); title = f'ذكرها ابن العربي في سورة {N[s]}'
        else: title = label + (' …' if to else '')
        anchors = [dict(s=s)] if parts[0] == '*' else ([dict(s=s2, a=a2)] if re.match(r'^\d+:\d+$', parts[0]) else [dict(s=s, a=a, **({'to': to} if to and to > a else {}))])
        out.setdefault(s, []).append({'id': mkid(s, a), 'kind': 'hukm', 'title': f'﴿{title}﴾' if parts[0] != '*' and not re.match(r'^\d', parts[0]) else title,
                                      'status': 'draft', 'anchors': anchors, 'evidence': [cite]})
os.makedirs(f'{ROOT}/content/ahkam', exist_ok=True)
for f in glob.glob(f'{ROOT}/content/ahkam/*.json'): os.remove(f)
def order(x):
    a = x['anchors'][0]; return (a.get('a') or 0)
for s, L in sorted(out.items()):
    L.sort(key=order)
    with open(f'{ROOT}/content/ahkam/{s:03d}.json', 'w') as f:
        f.write('[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False) for x in L) + '\n]\n')
nd = sum(1 for L in out.values() for x in L if x.get('aqwal'))
nq = sum(1 for L in out.values() for x in L for v in x['evidence'] if v.get('text'))
nv = sum(1 for L in out.values() for x in L for v in x['evidence'] if v.get('verified'))
print(f'{sum(map(len, out.values()))} مدخلًا في {len(out)} سورة؛ فهرس ابن العربي {n_census} موضعًا؛ مسائل مفصلة {nd}؛ نقول {nq} منها {nv} مطابقة')
