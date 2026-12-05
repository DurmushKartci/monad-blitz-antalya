"""Panonun Kişiler sayfası: rehberdeki kişiler ve tek kişinin sayfası; salt okunur."""
from __future__ import annotations

from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'core'))
import kisiler  # noqa: E402

PERSON = re.compile(r'[a-z][a-z0-9-]{0,47}')
LIMIT = 512 * 1024


def _row(person):
    return {'kimlik': person['id'], 'ad': person['name'], 'tur': person['kind'], 'turAdi': kisiler.KINDS[person['kind']],
            'kurum': person.get('org') or '', 'rol': person.get('role') or '', 'yazilislar': person.get('aliases') or [],
            'dogrulandi': bool(person.get('verified')), 'ekipUyesi': person.get('contributor') or None}


def _bound(root):
    return set(kisiler.links(root))


def people(root):
    try:
        bound = _bound(root)
        rows = [dict(_row(person), rokuos=person['id'] in bound) for person in kisiler.everyone(root)]
    except (OSError, ValueError) as error:
        return {'kisiler': [], 'hata': str(error)}
    return {'kisiler': rows, 'sayilar': {kind: sum(1 for row in rows if row['tur'] == kind) for kind in kisiler.KINDS},
            'dogrulanmadi': sum(1 for row in rows if not row['dogrulandi'])}


def person(root, identifier):
    if not PERSON.fullmatch(identifier or ''):
        return None
    try:
        found = next((row for row in kisiler.everyone(root) if row['id'] == identifier), None)
    except (OSError, ValueError):
        return None
    if found is None:
        return None
    page, notes = Path(root) / 'people' / f'{identifier}.md', ''
    try:
        if page.is_file() and not page.is_symlink() and page.stat().st_size <= LIMIT:
            text = page.read_text(encoding='utf-8')
            if kisiler.START in text and kisiler.END in text:  # araçların kişi için biriktirdiği bölüm (ör. toplantılar)
                notes = text[text.index(kisiler.START) + len(kisiler.START):text.index(kisiler.END)].strip()
    except OSError:
        notes = ''
    return dict(_row(found), yol=f'people/{identifier}.md', notlar=notes, rokuos=identifier in _bound(root))
