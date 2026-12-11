# يطابق طرف الآية في عنوان ابن العربي بموضعه في المصحف
import json, re, sys, glob, importlib.util, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
Q = json.load(open(f'{ROOT}/src/data/quran.json'))
def norm(t):
    t = re.sub(r'[ؐ-ًؚ-ٰٟۖ-ۭـ]', '', t)
    t = t.replace('ٱ','ا')
    t = re.sub('[أإآ]', 'ا', t).replace('ى','ي').replace('ة','ه').replace('ؤ','و').replace('ئ','ي').replace('ء','')
    t = re.sub(r'[^ء-ي ]', ' ', t)
    return re.sub(r'\s+', ' ', t).strip()
AY = {}
for k, v in Q['ayat'].items():
    s, a = map(int, k.split(':')); AY.setdefault(s, []).append((a, norm(v['t'])))
def nz(t):
    t = norm(t).replace('ه','ت').replace('ا','').replace(' ','').replace('ي','').replace('و','')
    return re.sub(r'(.)\1+', r'\1', t)
def find(s, frag, after=0):
    f = nz(frag)
    # جرّب أطوالًا متناقصة من بداية الطرف
    for L in (len(f), 30, 20, 14, 10):
        sub = f[:L]
        hits = [a for a, t in AY[s] if sub in nz(t)]
        if hits:
            later = [a for a in hits if a >= after]
            return (later or hits)[0], len(hits)
    # آية تمتد: جرّب ضم آيتين
    for i in range(len(AY[s]) - 1):
        if f[:20] in nz(AY[s][i][1] + AY[s][i+1][1]): return AY[s][i][0], 1
    return None, 0
def load(path):
    spec = importlib.util.spec_from_file_location('m', path); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m.C
if __name__ == '__main__':
    for p in sorted(glob.glob(f'{ROOT}/scripts/ahkam/c*.py')):
        last = {}
        for s, pid, frag in load(p):
            parts = frag.split('|')
            if parts[0] == '*' or re.match(r'^\d+:\d+$', parts[0]):
                last[s] = last.get(s, 0); continue
            m = re.match(r'^#(\d+) ', parts[0])
            a, n = (int(m.group(1)), 1) if m else find(s, parts[0], last.get(s, 0))
            to = None
            if len(parts) > 1: to, _ = find(s, parts[-1], a or 0)
            if a is None or n > 1: print('?' if a is None else f'{n}x', s, a, pid, frag)
            if a: last[s] = a
