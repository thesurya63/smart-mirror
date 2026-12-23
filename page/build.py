"""Puts the picture data and the starter program into the page: python page/build.py <page.json from tools/parts-layers.py>"""
import html, os, sys
here = os.path.dirname(os.path.abspath(__file__)); read = lambda p: open(os.path.join(here, p), encoding='utf-8').read()
data = os.path.join(here, 'picture.json')
if len(sys.argv) > 1: open(data, 'w').write(open(sys.argv[1]).read())
page = read('template.html').replace('@@PIC@@', open(data).read())
for mark, f in (('CMD', 'setup.txt'), ('PY', 'starter/mirror.py'), ('SH', 'starter/start.sh')): page = page.replace(f'@@{mark}@@', html.escape(read(f).strip(), quote=False))
open(os.path.join(here, 'index.html'), 'w', encoding='utf-8').write(page); print(len(page) // 1024, 'KB')
