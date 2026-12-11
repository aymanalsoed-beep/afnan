# أدوات: q.py يخرج النقول غير المطابقة لـverify_quotes، ok.py يعلّمها مطابقة بعد التحقق
import json, sys, glob, importlib.util, os, re
D = os.path.dirname(os.path.abspath(__file__))
BOOKS = {'jassas': 23579, 'kiya': 23582, 'ibnarabi': 1464, 'qurtubi': 20855}
def load(p):
    spec = importlib.util.spec_from_file_location('m', p); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m.E
def key(b, l, t): return f'{b}|{l}|{re.sub(r"\s+", " ", t).strip()}'
def vok():
    f = f'{D}/vok.txt'
    return set(open(f).read().splitlines()) if os.path.exists(f) else set()
def pending(files=None):
    ok = vok(); out = []
    for p in sorted(files or glob.glob(f'{D}/h*.py')):
        for e in load(p):
            for b, l, sp, t in e['ev']:
                k = key(b, l, t)
                if k not in ok and k not in [x[0] for x in out]: out.append((k, b, l, t))
    return out
if __name__ == '__main__':
    cmd = sys.argv[1]
    P = pending()
    if cmd == 'q':
        n = int(sys.argv[2]) if len(sys.argv) > 2 else 40
        print(len(P), 'pending', file=sys.stderr)
        print(json.dumps([{'book_id': BOOKS[b], 'location': l, 'text': t} for _, b, l, t in P[:n]], ensure_ascii=False))
    elif cmd == 'ok':  # ok N [skip idx...] : علّم أول N مطابقة، إلا المذكورة أرقامها (من 1)
        n = int(sys.argv[2]); skip = {int(x) for x in sys.argv[3:]}
        with open(f'{D}/vok.txt', 'a') as f:
            for i, (k, *_) in enumerate(P[:n], 1):
                if i not in skip: f.write(k + '\n')
        print('marked', n - len(skip))
