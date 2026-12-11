#!/usr/bin/env python3
"""ينزّل نصوص كتب المصادر كاملة من «تراث» (api.turath.io) إلى content/library/.

لكل كتاب في content/books.json حقل lib (رقمه في الشاملة/تراث) يُنزَّل:
  content/library/<key>/meta.json   بطاقة الكتاب: العنوان والطبعة والأجزاء والفهرس
  content/library/<key>/<ج>.json    صفحات الجزء: [{"p": رقم الصفحة المطبوع, "t": النص}]

يُحفظ نص المؤلف وحده: تُحذف حواشي المحققين (إلا إن كان في books.json "notes": "author"،
أي أن الحواشي للمؤلف نفسه فتبقى بعد سطر «---») (ما بعد الخط ____ في الصفحة) وأرقام
إحالاتها في المتن، وتُترك الصفحات التي يعلّمها «تراث» بأنها لغير المؤلف (المقدمات).
التنزيل يُستأنف: الصفحات المنزّلة تُحفظ في .cache/turath/ فلا تُطلب ثانية.

الاستعمال:
  python3 scripts/fetch_books.py            كل الكتب التي لها lib
  python3 scripts/fetch_books.py gharnati   كتاب واحد أو أكثر بمعرّفاتها
يحتاج الوصول إلى api.turath.io (وfiles.turath.io إن وُجد ملف الكتاب كاملًا).
"""
import concurrent.futures as cf
import html
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIB = os.path.join(ROOT, 'content', 'library')
CACHE = os.path.join(ROOT, '.cache', 'turath')
API = 'https://api.turath.io'
UA = {'User-Agent': 'afnan-library/1.0'}
WORKERS = int(os.environ.get('WORKERS', '6'))


def get_json(url, tries=5):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read().decode('utf-8'))
        except Exception:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(2 ** i)


def as_obj(x):
    return json.loads(x) if isinstance(x, str) else (x or {})


# ---------------------------------------------------------------- تنظيف النص
FOOT_SPLIT = re.compile(r'\n?_{4,}\n?')
TITLE = re.compile(r'<span[^>]*data-type=["\']?title["\']?[^>]*>(.*?)</span>', re.S)
TAG = re.compile(r'<[^>]+>')
# رقم الحاشية في أول سطرها: «(١) ...» أو «١ ...»
FOOT_NO = re.compile(r'^\s*\(?([٠-٩0-9]{1,3})\)?[\s\-]', re.M)
# ما قبل رقم الإحالة المجرد في المتن: حرف أو حركة أو قوس أو علامة تنصيص
MARK_PREV = r'[\u0621-\u0652\u0670\]\)»"\'﴾]'


def tidy(text):
    text = TITLE.sub(lambda m: '\n## ' + TAG.sub('', m.group(1)).strip() + '\n', text)
    text = html.unescape(TAG.sub('', text))
    text = re.sub(r'[ \t]+\n', '\n', text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text.strip()


def clean_page(raw, keep_notes=False):
    """نص المؤلف وحده: بلا حواشي المحققين ولا أرقام إحالاتها، والعناوين أسطر تبدأ بـ «## ».

    keep_notes: الحواشي للمؤلف نفسه (طبعة بلا محقق)، فتبقى بعد سطر «---» وتبقى أرقامها."""
    parts = FOOT_SPLIT.split(raw or '', maxsplit=1)
    text = parts[0]
    if keep_notes:
        notes = tidy(parts[1]) if len(parts) > 1 else ''
        return tidy(text) + ('\n\n---\n' + notes if notes else '')
    if len(parts) > 1:
        # أرقام الحواشي الموجودة في هذه الصفحة وحدها تُحذف من المتن
        for n in set(FOOT_NO.findall(parts[1])):
            e = re.escape(n)
            text = re.sub(r'\s?\(' + e + r'\)', '', text)
            text = re.sub(r'(?<=' + MARK_PREV + r') ?' + e + r'(?![٠-٩0-9/])', '', text)
    return tidy(text)


# ---------------------------------------------------------------- التنزيل
def fetch_book_meta(bid):
    d = get_json(f'{API}/book?id={bid}&include=indexes&ver=3')
    meta = as_obj(d.get('meta'))
    idx = as_obj(d.get('indexes'))
    return meta, idx


def fetch_page(bid, i):
    """الصفحة رقم i (ترقيم «تراث» الداخلي، من 1). تُحفظ في الذاكرة المؤقتة."""
    p = os.path.join(CACHE, str(bid), f'{i}.json')
    if os.path.exists(p):
        with open(p, encoding='utf-8') as f:
            return json.load(f)
    d = get_json(f'{API}/page?book_id={bid}&pg={i}&ver=3')
    out = {'text': d.get('text', ''), 'meta': as_obj(d.get('meta'))}
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False)
    return out


def vol_label(v):
    return str(v).strip() or '1'


def build(key, book):
    bid = book['lib']
    print(f'— {key} ({bid}): {book["title"]}', flush=True)
    meta, idx = fetch_book_meta(bid)
    page_map = idx.get('page_map') or []
    total = len(page_map)
    non_author = set()
    for x in idx.get('non_author') or []:
        if isinstance(x, int):
            non_author.add(x)
        elif isinstance(x, (list, tuple)) and len(x) == 2:
            non_author.update(range(x[0], x[1] + 1))
    # من أين يبدأ كلام المؤلف: حقل from في books.json (رقم الصفحة الداخلي في «تراث»)
    # يُقدَّم على author_page_start، لأن «تراث» لا يعلّم مقدمات المحققين في كل الكتب
    start = int(book.get('from') or meta.get('author_page_start') or 1)
    # الصفحات بلا ترقيم مطبوع (page_map فارغ) ملاحق أضافها الناشر الرقمي، لا من الطبعة
    wanted = [i for i in range(1, total + 1)
              if i >= start and i not in non_author and page_map[i - 1]]
    print(f'  {total} صفحة، يُنزَّل منها {len(wanted)}', flush=True)

    pages = {}
    done = 0
    with cf.ThreadPoolExecutor(WORKERS) as ex:
        futs = {ex.submit(fetch_page, bid, i): i for i in wanted}
        for fut in cf.as_completed(futs):
            pages[futs[fut]] = fut.result()
            done += 1
            if done % 500 == 0:
                print(f'  {done}/{len(wanted)}', flush=True)

    # تجميع الصفحات على الأجزاء بترقيم الطبعة
    vols, order, internal = {}, [], {}
    for i in wanted:
        pm = str(page_map[i - 1])
        v, p = pm.split(',', 1) if ',' in pm else ('1', pm)
        v = vol_label(v)
        t = clean_page(pages[i]['text'], book.get('notes') == 'author')
        if v not in vols:
            vols[v] = []
            order.append(v)
        lst = vols[v]
        pn = p.strip()
        # رقم مكرر في الجزء نفسه (نادر): يُميَّز بلاحقة
        if any(x['p'] == pn for x in lst):
            k = 2
            while any(x['p'] == f'{pn}-{k}' for x in lst):
                k += 1
            pn = f'{pn}-{k}'
        lst.append({'p': pn, 't': t})
        internal[i] = (v, pn)

    toc = []
    for h in idx.get('headings') or []:
        loc = internal.get(h.get('page'))
        if loc:
            toc.append({'t': h['title'].strip(), 'l': h.get('level', 1), 'v': loc[0], 'p': loc[1]})

    out = os.path.join(LIB, key)
    os.makedirs(out, exist_ok=True)
    for f in os.listdir(out):
        os.remove(os.path.join(out, f))
    for v in order:
        with open(os.path.join(out, f'{v}.json'), 'w', encoding='utf-8') as f:
            json.dump(vols[v], f, ensure_ascii=False, separators=(',', ':'))
    card = {
        'key': key, 'lib': bid, 'name': meta.get('name'), 'info': meta.get('info', ''),
        'volumes': [{'v': v, 'n': len(vols[v]), 'first': vols[v][0]['p'], 'last': vols[v][-1]['p']} for v in order],
        'toc': toc, 'pages': sum(len(x) for x in vols.values()),
        'source': f'https://app.turath.io/book/{bid}', 'fetched': time.strftime('%Y-%m-%d'),
    }
    with open(os.path.join(out, 'meta.json'), 'w', encoding='utf-8') as f:
        json.dump(card, f, ensure_ascii=False, indent=1)
    print(f'  حُفظ: {card["pages"]} صفحة في {len(order)} جزءًا', flush=True)


def main():
    with open(os.path.join(ROOT, 'content', 'books.json'), encoding='utf-8') as f:
        books = json.load(f)
    keys = sys.argv[1:] or [k for k, b in books.items() if b.get('lib')]
    for k in keys:
        if not books.get(k, {}).get('lib'):
            sys.exit(f'لا حقل lib للكتاب {k} في books.json')
        build(k, books[k])


if __name__ == '__main__':
    main()
