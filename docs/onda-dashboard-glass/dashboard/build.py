"""Build the dashboard previews from their templates + the shared ONDA tokens + the official mark.
    python3 dashboard/build.py
"""
import base64, pathlib

here = pathlib.Path(__file__).parent
ds = here.parent / 'design-system'
tokens = (ds / 'onda-tokens.css').read_text(encoding='utf-8')
mark = base64.b64encode((ds / 'onda-mark.png').read_bytes()).decode()
for name in ['dashboard-shell', 'dashboard-glass']:
    tpl = (here / (name + '.template.html')).read_text(encoding='utf-8')
    out = tpl.replace('/*@@TOKENS@@*/', tokens).replace('@@MARK@@', mark)
    (here / (name + '.html')).write_text(out, encoding='utf-8')
    print(name + '.html', len(out) // 1024, 'KB')
