"""Add one Arabic-to-English entry to assets/i18n-data.js, in place.

Use this instead of tools-i18n/build-data.py, which regenerates the whole file
from the stale TSVs and deletes every entry that was added directly.

  python3 tools-i18n/add-entry.py --var sent --ar "الجملة" --en "The sentence"
  python3 tools-i18n/add-entry.py --var names --ar "الاسم" --en "The name"
  python3 tools-i18n/add-entry.py ... --replace      # change an existing entry
  python3 tools-i18n/add-entry.py ... --dry-run      # show, do not write

It also bumps DATA_V in assets/i18n.js to the new file hash and syntax-checks
both files with node. Prices, claims and dimensions stay as written.
"""
import argparse, hashlib, json, os, re, subprocess, sys

here = os.path.dirname(os.path.abspath(__file__))
repo = os.path.dirname(here)
DATA = os.path.join(repo, 'assets', 'i18n-data.js')
ENGINE = os.path.join(repo, 'assets', 'i18n.js')
VARS = {'names': 'DVI18N_NAMES', 'sent': 'DVI18N_SENT'}


def block_bounds(text, var):
    start = text.index('window.%s = {' % var) + len('window.%s = {' % var)
    end = text.index('\n};', start)
    return start, end


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--var', choices=sorted(VARS), default='sent')
    ap.add_argument('--ar', required=True)
    ap.add_argument('--en', required=True)
    ap.add_argument('--replace', action='store_true')
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()

    var = VARS[a.var]
    text = open(DATA, encoding='utf-8').read()
    start, end = block_bounds(text, var)
    body = text[start:end]

    key = json.dumps(a.ar, ensure_ascii=False) + ': '
    val = json.dumps(a.en, ensure_ascii=False)
    existing = re.search(re.escape(key) + r'"((?:[^"\\]|\\.)*)"', body)

    if existing:
        old = json.loads('"%s"' % existing.group(1))
        if old == a.en:
            print('already present, nothing to do: %s' % a.ar)
            return 0
        if not a.replace:
            print('already present with other English (%s); pass --replace to change it: %s' % (old, a.ar))
            return 1
        body = body[:existing.start()] + key + val + body[existing.end():]
        action = 'replaced'
    else:
        body = body.rstrip()
        if body.endswith(','):
            body = body[:-1]
        body += ',\n' + key + val
        action = 'added'

    new = text[:start] + body + text[end:]
    if a.dry_run:
        print('would be %s in %s: %s' % (action, var, a.ar))
        return 0

    open(DATA, 'w', encoding='utf-8').write(new)

    digest = hashlib.sha1(new.encode('utf-8')).hexdigest()[:8]
    engine = open(ENGINE, encoding='utf-8').read()
    engine2 = re.sub(r"var DATA_V = '[0-9a-f]+';", "var DATA_V = '%s';" % digest, engine, count=1)
    open(ENGINE, 'w', encoding='utf-8').write(engine2)

    for f in (DATA, ENGINE):
        subprocess.run(['node', '--check', f], check=True)
    print('%s in %s; DATA_V now %s; node --check ok' % (action, var, digest))
    return 0


if __name__ == '__main__':
    sys.exit(main())
