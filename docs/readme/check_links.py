"""Check local destinations in the root README; no network access."""
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]


class HTMLLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        self.links.extend(value for key, value in attrs
                          if key in {"href", "src"} and value)


def check():
    source = (ROOT / "README.md").read_text()
    prose = re.sub(r"^```[^\n]*\n.*?^```\s*$", "", source,
                   flags=re.MULTILINE | re.DOTALL)
    html = HTMLLinks()
    html.feed(prose)
    links = html.links + re.findall(r"!?\[[^\]\n]*\]\(<?([^\s)>]+)>?\)", prose)
    links += re.findall(r"^\s*\[[^\]]+\]:\s*<?([^\s>]+)", prose, re.MULTILINE)
    checked = set()
    errors = []
    for link in links:
        url = urlsplit(link)
        if url.scheme or url.netloc or not url.path:
            continue
        path = (ROOT / unquote(url.path)).resolve()
        checked.add(path)
        if not path.exists():
            errors.append(f"Kırık bağlantı: {link}")
    for path in checked:
        if path.suffix == ".svg" and path.exists():
            svg = ET.parse(path)
            for element in svg.iter():
                if element.tag.rsplit("}", 1)[-1] in {"script", "foreignObject"}:
                    errors.append(f"SVG içinde desteklenmeyen öğe: {path.name}")
                for key, value in element.attrib.items():
                    if key.rsplit("}", 1)[-1] == "href" and not value.startswith("#"):
                        errors.append(f"SVG dış kaynak içeriyor: {path.name}")
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print(f"README: {len(checked)} göreli hedef mevcut; SVG XML ve gömülü kaynak kontrolü geçti.")
    return 0


if __name__ == "__main__":
    sys.exit(check())
