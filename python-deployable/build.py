"""Bundle the browser game and its Bayesian tutor into one offline HTML page."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def build():
    src = ROOT / 'src'
    config = {name: json.loads((src / f'{name}.json').read_text(encoding='utf-8'))
              for name in ('curriculum', 'tutor')}
    html = (src / 'index.template.html').read_text(encoding='utf-8')
    script = '\n'.join((
        'const CONFIG = ' + json.dumps(config, separators=(',', ':')) + ';',
        *((src / name).read_text(encoding='utf-8') for name in ('tutor.js', 'game.js', 'app.js')),
    ))
    html = html.replace('/* STYLES */', (src / 'styles.css').read_text(encoding='utf-8'))
    html = html.replace('/* SCRIPTS */', script)
    (ROOT / 'index.html').write_text(html, encoding='utf-8')
    print('Built index.html with the BKT tracker and MDP planner')


if __name__ == '__main__':
    build()
