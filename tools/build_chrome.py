"""Puts the shared page and the extension files together: python tools/build_chrome.py"""
import pathlib, shutil, zipfile
root = pathlib.Path(__file__).resolve().parent.parent
out = root / 'build' / 'chrome' / 'slagalica-resavac'
if out.exists():
    shutil.rmtree(out)
out.mkdir(parents=True)
for f in ['style.css', 'solvers.js', 'screen.js', 'mozak.js', 'igraj.js', 'memory.js', 'text.js', 'app.js', 'words.csv', 'mozak.bin']:
    shutil.copy(root / 'slagalica' / f, out)
for f in [*(root / 'chrome' / 'src').iterdir(), *(root / 'chrome' / 'icons').glob('*.png')]:
    shutil.copy(f, out)
html = (root / 'slagalica/index.html').read_text('utf8')
mark = '<script src="solvers.js"></script>'
assert html.count(mark) == 1
(out / 'index.html').write_text(html.replace(mark, '<script src="bridge.js"></script>\n' + mark), 'utf8')
target = root / 'build' / 'slagalica-resavac-chrome.zip'
with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED) as z:
    for f in sorted(out.iterdir()):
        z.write(f, f'slagalica-resavac/{f.name}')
print(target, target.stat().st_size)
