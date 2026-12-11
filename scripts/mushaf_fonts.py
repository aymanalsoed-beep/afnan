"""يحوّل خطوط صفحات مصحف المدينة (QPC V2، 604 ملفات ttf من مستودع مرقوم) إلى woff2، فيصغر حجمها نحو الثُّمن.
الاستعمال: python3 scripts/mushaf_fonts.py <مجلد ملفات p*.ttf> public/fonts/pages
يحتاج: pip install fonttools brotli
"""
import sys, pathlib
from fontTools.ttLib import TTFont
src, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
from concurrent.futures import ProcessPoolExecutor

def conv(f):
    t = TTFont(f); t.flavor = 'woff2'; t.save(out / (f.stem + '.woff2'))

if __name__ == '__main__':
    files = sorted(src.glob('p*.ttf'))
    with ProcessPoolExecutor() as ex: list(ex.map(conv, files))
    print(len(files), 'خطًّا')
