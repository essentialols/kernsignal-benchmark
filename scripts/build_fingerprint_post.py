"""Build the post from its template, the numbers in data.json and the data behind the interactive figures.

    python -m scripts.build_fingerprint_post            # writes artifacts/fingerprint/post.html

Placeholders in docs/fingerprint/post.template.html:
    {{f:key}}            a formatted number from data.json["facts"]
    {{asset:name}}       a file from docs/fingerprint/ (explorer.css, explorer.js), inlined
    {{explorer_data}}    artifacts/fingerprint/explorer.json, inlined for explorer.js
    <span class="nums" data-f="key"></span>   filled with the same fact (explorer.js refreshes it at load)
A missing key or file is an error, so no number in the post is typed by hand.
"""
from __future__ import annotations

import argparse
import html
import json
import re
from pathlib import Path


def build(template: str, facts: dict, explorer: str, assets: Path) -> str:
    def fact(key):
        if key not in facts:
            raise KeyError(f"fact '{key}' is not in data.json (run scripts.fingerprint without --twin-only?)")
        return html.escape(str(facts[key]))

    out = re.sub(r'(<span class="nums" data-f="(\w+)">)</span>', lambda m: m.group(1) + fact(m.group(2)) + '</span>', template)
    out = re.sub(r'\{\{f:(\w+)\}\}', lambda m: fact(m.group(1)), out)
    out = re.sub(r'\{\{asset:([\w.]+)\}\}', lambda m: (assets / m.group(1)).read_text(), out)
    out = out.replace('{{explorer_data}}', explorer)
    left = re.findall(r'\{\{(?:f|asset):\w+\}\}|\{\{explorer_data\}\}', out)
    if left:
        raise ValueError(f'unfilled placeholder left in the post: {left[0]}')
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--data', default='artifacts/fingerprint/data.json')
    ap.add_argument('--explorer', default='artifacts/fingerprint/explorer.json')
    ap.add_argument('--template', default='docs/fingerprint/post.template.html')
    ap.add_argument('--out', default='artifacts/fingerprint/post.html')
    a = ap.parse_args(argv)
    tpl = Path(a.template)
    page = build(tpl.read_text(), json.loads(Path(a.data).read_text())['facts'], Path(a.explorer).read_text(), tpl.parent)
    Path(a.out).write_text(page)
    print(f'wrote {a.out} ({len(page) // 1024} KB)')


if __name__ == '__main__':
    main()
