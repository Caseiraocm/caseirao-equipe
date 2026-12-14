"""Integra o simulador na cópia local da Central."""
import re
import sys
from pathlib import Path
from shutil import copyfile

root = Path(sys.argv[1]).resolve() if len(sys.argv) == 2 else Path.cwd()
package = Path(__file__).resolve().parent
index = root / "index.html"
central = root / "js/central-compacta.js"
html = index.read_text(encoding="utf-8")
script = central.read_text(encoding="utf-8")
hook = "    window.caseiraoFiscal?.addAction(dock.querySelector('.statusDockOptions'), order);"
anchor = "    body.appendChild(dock);"
pattern = r'<script\b[^>]*\bsrc=["\']\./js/central-compacta\.js(?:\?[^"\']*)?["\'][^>]*></script>'
matches = list(re.finditer(pattern, html))
if len(matches) != 1 or script.count(anchor) != 1 or ".statusDockOptions" not in script:
    raise SystemExit("A estrutura da Central é diferente. Nenhum arquivo alterado.")
match = matches[0]
tag = match.group()
missing = []
if "./css/caseirao-fiscal.css" not in html:
    missing.append('<link rel="stylesheet" href="./css/caseirao-fiscal.css?v=1">')
if "./js/caseirao-fiscal.js" not in html:
    missing.append('<script src="./js/caseirao-fiscal.js?v=1"></script>')
updated_tag = re.sub(r'central-compacta\.js(?:\?[^"\']*)?', 'central-compacta.js?v=20261214-simulacao-fiscal', tag)
updated_html = html[:match.start()] + "\n".join(missing + [updated_tag]) + html[match.end():]
updated_script = script if hook in script else script.replace(anchor, anchor + "\n" + hook, 1)
for path, original, updated in ((index, html, updated_html), (central, script, updated_script)):
    if original != updated:
        backup = path.with_name(path.name + ".antes-fiscal")
        if not backup.exists():
            copyfile(path, backup)
        path.write_text(updated, encoding="utf-8")
for relative in ("css/caseirao-fiscal.css", "js/caseirao-fiscal.js"):
    destination = root / relative
    destination.parent.mkdir(exist_ok=True)
    if not destination.exists():
        copyfile(package / relative, destination)
print("Simulador ligado ao menu Outras ações.")
