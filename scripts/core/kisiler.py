#!/usr/bin/env python3
"""Kişi rehberi: ekip, müşteri ve dış kişiler tek yerde. Ekle, düzelt, birleştir, unut, ara.

Rehber proje dosyasıdır (`people/registry.json`) ve ekipçe görülür; bu yüzden yalnız ad, kurum, rol ve adın
yazılışları tutulur. İletişim bilgisi, ses izi ve RokuOS bağı buraya yazılmaz. Python 3.11+, standart kütüphane.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import roku_project as p  # noqa: E402

ROOT = p.ROOT
FILE = "people/registry.json"
KINDS = {"ekip": "Ekip", "musteri": "Müşteri", "dis": "Dış"}
LINKS = ".roku-local/people/rokuos.json"   # kişilerin RokuOS kayıtlarına bağı: yalnız bu makinede
ORGS = ".roku-local/people/rokuos-kurumlar.json"   # kurumların RokuOS kurum kartına bağı: yalnız bu makinede
VOICES = ".roku-local/people/sesler"   # ses izleri: yalnız bu makinede, Git dışında
START, END = "<!-- kisiler:baslangic -->", "<!-- kisiler:bitis -->"
FIELDS = {"id", "name", "kind", "org", "role", "aliases", "verified", "contributor"}
CONTACT = re.compile(r"@|https?://|\+?\d[\d\s().-]{7,}\d")


def fold(text):
    """Karşılaştırma için sadeleştirir: küçük harf, Türkçe harfler düz, noktalama boşluk."""
    table = str.maketrans("çğıöşüâîûÇĞİÖŞÜ", "cgiosuaiucgiosu")
    return " ".join(re.sub(r"[^a-z0-9]+", " ", str(text).translate(table).lower()).split())


def clean(value, what, limit=80):
    value = " ".join(str(value or "").split())
    if len(value) > limit or any(mark in value for mark in "|<>[]*`"):
        raise ValueError(f"Geçersiz {what}: {value[:40]}")
    if CONTACT.search(value):
        raise ValueError(f"{what.capitalize()} iletişim bilgisi taşıyamaz (e-posta, telefon, adres); rehber ekipçe görülür.")
    return value


def load(root):
    path = Path(root) / FILE
    if not path.is_file():
        return {"schemaVersion": 1, "people": []}
    data = p.read_json(path)
    if data.get("schemaVersion") != 1 or not isinstance(data.get("people"), list):
        raise ValueError("Geçersiz kişi rehberi.")
    for person in data["people"]:
        if not set(person) <= FIELDS or person.get("kind") not in KINDS or not person.get("id") or not person.get("name"):
            raise ValueError("Rehberde bilinmeyen alan ya da eksik kayıt var.")
    return data


def contributors(root):
    try:
        return [x for x in p.read_json(Path(root) / "contributions/registry.json")["contributors"] if x.get("id")]
    except (OSError, ValueError, KeyError):
        return []


def everyone(root):
    """Rehberdeki kişiler ve rehbere yazılmamış ekip üyeleri; ekip üyesi her zaman görünür."""
    people = [dict(person) for person in load(root)["people"]]
    linked = {person.get("contributor") for person in people}
    for member in contributors(root):
        if member["id"] not in linked:
            people.append({"id": member["id"], "name": member.get("name") or member["id"], "kind": "ekip", "org": "", "role": "",
                           "aliases": [], "verified": True, "contributor": member["id"], "implicit": True})
    return sorted(people, key=lambda person: (list(KINDS).index(person["kind"]), fold(person["name"])))


def names(person):
    return [person["name"], *person.get("aliases", [])]


def find(root, text):
    """Ada ya da yazılışına göre adaylar: önce tam eşleşen, sonra adın bir parçası tutan (ör. yalnız ilk ad)."""
    wanted = fold(text)
    if not wanted:
        return []
    exact, partial = [], []
    for person in everyone(root):
        folded = [fold(name) for name in names(person)]
        if wanted in folded:
            exact.append(person)
        elif any(set(wanted.split()) <= set(name.split()) or set(name.split()) <= set(wanted.split()) for name in folded):
            partial.append(person)
    return [dict(person, eslesme="tam") for person in exact] + [dict(person, eslesme="benzer") for person in partial]


def get(root, identifier):
    person = next((person for person in everyone(root) if person["id"] == identifier), None)
    if person is None:
        raise ValueError(f"Rehberde böyle bir kişi yok: {identifier}")
    return person


def save(root, data):
    data["people"].sort(key=lambda person: person["id"])
    p.write_json(Path(root) / FILE, data)
    render(root)


def add(root, name, kind, org="", role="", aliases=(), verified=True, contributor=None):
    with p.project_lock(root):
        name, org, role = clean(name, "ad"), clean(org, "kurum"), clean(role, "rol")
        if not name or kind not in KINDS:
            raise ValueError("Ad ve tür gerekli; tür ekip, musteri ya da dis olmalı.")
        same = [person for person in find(root, name) if person["eslesme"] == "tam"]
        if same and not (contributor and same[0].get("implicit") and same[0]["contributor"] == contributor):
            raise ValueError(f"Bu ad rehberde var: {same[0]['id']} ({same[0]['name']}). Yeni kayıt açılmadı; gerekiyorsa `duzenle` ya da `--yazilis` kullan.")
        if contributor and contributor not in {member["id"] for member in contributors(root)}:
            raise ValueError("Bağlanacak ekip üyesi sicilde yok.")
        data = load(root)
        taken = {person["id"] for person in everyone(root)} - ({contributor} if contributor else set())
        base = contributor or re.sub(r"[^a-z0-9]+", "-", fold(name)).strip("-")[:40] or "kisi"
        identifier, counter = base, 2
        while identifier in taken:
            identifier, counter = f"{base}-{counter}", counter + 1
        person = {"id": identifier, "name": name, "kind": "ekip" if contributor else kind, "org": org, "role": role,
                  "aliases": sorted({clean(alias, "yazılış") for alias in aliases if clean(alias, "yazılış") and fold(alias) != fold(name)}),
                  "verified": bool(verified), "contributor": contributor}
        data["people"].append(person)
        save(root, data)
        return person


def edit(root, identifier, name=None, kind=None, org=None, role=None, aliases=(), verified=None):
    with p.project_lock(root):
        current = get(root, identifier)
        data = load(root)
        if current.get("implicit"):  # rehbere henüz yazılmamış ekip üyesi: ilk düzeltmede kaydı açılır
            current.pop("implicit")
            data["people"].append(current)
        person = next(person for person in data["people"] if person["id"] == identifier)
        if name is not None:
            new = clean(name, "ad")
            if any(other["id"] != identifier and other["eslesme"] == "tam" for other in find(root, new)):
                raise ValueError("Bu ad başka bir kişide var; gerekiyorsa `birlestir`.")
            if fold(new) != fold(person["name"]):
                person["aliases"] = sorted(set(person.get("aliases", [])) | {person["name"]})
            person["name"] = new
        if kind is not None:
            if kind not in KINDS or (person.get("contributor") and kind != "ekip"):
                raise ValueError("Geçersiz tür; ekip üyesinin türü değişmez.")
            person["kind"] = kind
        if org is not None:
            person["org"] = clean(org, "kurum")
        if role is not None:
            person["role"] = clean(role, "rol")
        if aliases:
            person["aliases"] = sorted(set(person.get("aliases", [])) | {clean(alias, "yazılış") for alias in aliases if fold(alias) != fold(person["name"])})
        if verified is not None:
            person["verified"] = bool(verified)
        save(root, data)
        return person


def merge(root, source, target):
    """`source` kişisini `target` içine alır: adı ve yazılışları hedefe geçer, kaydı ve sayfası silinir."""
    with p.project_lock(root):
        if source == target:
            raise ValueError("Kişi kendisiyle birleştirilemez.")
        gone, kept = get(root, source), get(root, target)
        if gone.get("contributor"):
            raise ValueError("Ekip üyesi başka bir kişinin içine alınamaz; hedef o olmalı.")
        data = load(root)
        if kept.get("implicit"):
            kept.pop("implicit")
            data["people"].append(kept)
        person = next(person for person in data["people"] if person["id"] == target)
        person["aliases"] = sorted((set(person.get("aliases", [])) | set(names(gone))) - {person["name"]})
        person["org"], person["role"] = person.get("org") or gone.get("org", ""), person.get("role") or gone.get("role", "")
        person["verified"] = bool(person.get("verified")) or bool(gone.get("verified"))
        data["people"] = [person for person in data["people"] if person["id"] != source]
        (Path(root) / "people" / f"{source}.md").unlink(missing_ok=True)
        voice, kept_voice = Path(root) / VOICES / f"{source}.json", Path(root) / VOICES / f"{target}.json"
        if voice.is_file() and not kept_voice.is_file():
            voice.rename(kept_voice)        # hedefin ses izi yoksa birleşenin izi ona geçer
        voice.unlink(missing_ok=True)
        save(root, data)
        return {"kalan": person, "silinen": source}


def forget(root, identifier):
    """Kişiyi rehberden ve sayfasından çıkarır. Ekip üyesi sicilde kalır; yalnız rehberdeki ek bilgisi silinir."""
    with p.project_lock(root):
        person = get(root, identifier)
        data = load(root)
        data["people"] = [row for row in data["people"] if row["id"] != identifier]
        (Path(root) / "people" / f"{identifier}.md").unlink(missing_ok=True)
        voice = Path(root) / VOICES / f"{identifier}.json"
        had_voice = voice.is_file()
        voice.unlink(missing_ok=True)
        bound = links(root)
        if bound.pop(identifier, None):
            p.write_json(Path(root) / LINKS, bound)
        save(root, data)
        return {"silinen": identifier, "ad": person["name"], "sesIzi": "silindi" if had_voice else "yoktu",
                "not": "Kayıt ve sayfa silindi; bu makinedeki ses izi de silindi (başka makinede saklandıysa orada ayrıca silinir). Daha önce commit edilmiş hâli Git geçmişinde durur; oradan çıkarmak ayrı bir iştir."
                       + (" Kişi ekip üyesi olduğu için ekip sicilinde kalır." if person.get("contributor") else "")}


def link(root, identifier, workspace, record):
    """Kişiyi RokuOS'taki kişi kaydına bağlar; bağ Git dışında, bu makinede durur."""
    with p.project_lock(root):
        get(root, identifier)
        path = Path(root) / LINKS
        data = p.read_json(path) if path.is_file() else {}
        data[identifier] = {"workspaceId": p.require_uuid(workspace), "personId": p.require_uuid(record)}
        path.parent.mkdir(parents=True, exist_ok=True)
        p.write_json(path, data)
        return {"kisi": identifier, **data[identifier]}


def links(root):
    path = Path(root) / LINKS
    try:
        return p.read_json(path) if path.is_file() else {}
    except (OSError, ValueError):
        return {}


def link_org(root, org, workspace, record):
    """Rehberde geçen kurumu RokuOS'taki kurum kartına bağlar; bağ Git dışında, bu makinede durur."""
    with p.project_lock(root):
        key = fold(org)
        if not key or key not in {fold(person.get("org", "")) for person in everyone(root)}:
            raise ValueError(f"Rehberde bu kurumdan kişi yok: {org}")
        path = Path(root) / ORGS
        data = org_links(root)
        data[key] = {"name": clean(org, "kurum"), "workspaceId": p.require_uuid(workspace), "institutionId": p.require_uuid(record)}
        path.parent.mkdir(parents=True, exist_ok=True)
        p.write_json(path, data)
        return {"kurum": data[key]["name"], "workspaceId": data[key]["workspaceId"], "institutionId": data[key]["institutionId"]}


def org_links(root):
    path = Path(root) / ORGS
    try:
        return p.read_json(path) if path.is_file() else {}
    except (OSError, ValueError):
        return {}


def unbound(root, identifiers=None):
    """RokuOS aktarımında eksik kalanlar: kişi kaydına bağlanmamış kişiler ve kurum kartına bağlanmamış kurumlar."""
    people, orgs, missing_people, missing_orgs = links(root), org_links(root), [], []
    if p.config(root).get("syncMode") == "off":   # RokuOS kullanmayan projede eksik olmaz
        return {"kisiler": [], "kurumlar": []}
    for person in everyone(root):
        if identifiers is not None and person["id"] not in identifiers:
            continue
        if person["id"] not in people:
            missing_people.append(person["id"])
        org = person.get("org") or ""
        if person["kind"] != "ekip" and org and fold(org) not in orgs and org not in missing_orgs:
            missing_orgs.append(org)
    return {"kisiler": missing_people, "kurumlar": missing_orgs}


def page(person):
    facts = [f"Tür: {KINDS[person['kind']]}"]
    if person.get("org"):
        facts.append(f"Kurum: {p.safe_inline(person['org'])}")
    if person.get("role"):
        facts.append(f"Rol: {p.safe_inline(person['role'])}")
    facts.append("Durum: " + ("doğrulandı" if person.get("verified") else "doğrulanmadı"))
    lines = [f"# {p.safe_inline(person['name'])}", "", " · ".join(facts), ""]
    if person.get("aliases"):
        lines += ["Adın yazılışları: " + ", ".join(p.safe_inline(alias) for alias in person["aliases"]) + ".", ""]
    return lines


def render(root):
    """Dizin tablosunu ve kişi sayfalarının üst bölümünü yeniden yazar; sayfadaki işaretli bölümlere dokunmaz."""
    root = Path(root)
    folder = root / "people"
    rows = []
    for person in everyone(root):
        link = f"[{p.safe_inline(person['name'])}]({person['id']}.md)" if not person.get("implicit") else p.safe_inline(person["name"])
        rows.append(f"| {link} | {KINDS[person['kind']]} | {p.safe_inline(person.get('org') or '')} | {p.safe_inline(person.get('role') or '')} | "
                    f"{'doğrulandı' if person.get('verified') else 'doğrulanmadı'} |")
        if person.get("implicit"):
            continue
        path = folder / f"{person['id']}.md"
        old = path.read_text(encoding="utf-8") if path.is_file() else ""
        kept = old[old.index(START):old.index(END) + len(END)] if START in old and END in old else f"{START}\n{END}"
        path.write_text("\n".join(page(person)) + kept + "\n\n[Kişiler](README.md)\n", encoding="utf-8")
    index = folder / "README.md"
    text = index.read_text(encoding="utf-8")
    if START not in text or END not in text:
        raise ValueError("people/README.md içindeki tablo işaretleri silinmiş.")
    table = ["| Kişi | Tür | Kurum | Rol | Durum |", "|---|---|---|---|---|", *rows] if rows else ["Henüz kişi yok."]
    index.write_text(text[:text.index(START) + len(START)] + "\n" + "\n".join(table) + "\n" + text[text.index(END):], encoding="utf-8")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    commands = parser.add_subparsers(dest="command", required=True)
    new = commands.add_parser("ekle", help="Rehbere kişi ekle.")
    new.add_argument("--ad", required=True)
    new.add_argument("--tur", choices=sorted(KINDS), required=True)
    new.add_argument("--ekip-uyesi", help="Kişi ekipteyse contributor kimliği; kayıt ona bağlanır.")
    change = commands.add_parser("duzenle", help="Kişinin adını, kurumunu, rolünü düzelt ya da yazılış ekle.")
    change.add_argument("kisi")
    change.add_argument("--ad")
    change.add_argument("--tur", choices=sorted(KINDS))
    change.add_argument("--dogrulandi", action="store_true", help="Proje sahibi kişiyi doğruladı.")
    for command in (new, change):
        command.add_argument("--kurum")
        command.add_argument("--rol")
        command.add_argument("--yazilis", action="append", default=[], help="Adın dökümde ya da ekranda görülen başka yazılışı; birden çok kez verilebilir.")
    new.add_argument("--dogrulanmadi", action="store_true", help="Kişi tahminle eklendi; proje sahibi henüz doğrulamadı.")
    joined = commands.add_parser("birlestir", help="İki kaydı tek kişide birleştir.")
    joined.add_argument("kisi")
    joined.add_argument("hedef")
    commands.add_parser("unut", help="Kişiyi rehberden ve sayfasından çıkar.").add_argument("kisi")
    bind = commands.add_parser("bagla", help="Kişiyi RokuOS'taki kişi kaydına bağla (bağ yalnız bu makinede durur).")
    bind.add_argument("kisi")
    bind.add_argument("--workspace-id", required=True)
    bind.add_argument("--rokuos-id", required=True)
    org = commands.add_parser("kurum-bagla", help="Rehberdeki kurumu RokuOS'taki kurum kartına bağla (bağ yalnız bu makinede durur).")
    org.add_argument("--kurum", required=True)
    org.add_argument("--workspace-id", required=True)
    org.add_argument("--rokuos-id", required=True)
    commands.add_parser("bul", help="Ada ya da yazılışına göre ara.").add_argument("ad")
    commands.add_parser("liste", help="Rehberdeki herkes.")
    commands.add_parser("yenile", help="Dizini ve kişi sayfalarını yeniden yaz.")
    args = parser.parse_args(argv)
    try:
        if args.command == "ekle":
            result = add(args.root, args.ad, args.tur, args.kurum or "", args.rol or "", args.yazilis, not args.dogrulanmadi, args.ekip_uyesi)
        elif args.command == "duzenle":
            result = edit(args.root, args.kisi, args.ad, args.tur, args.kurum, args.rol, args.yazilis, True if args.dogrulandi else None)
        elif args.command == "birlestir":
            result = merge(args.root, args.kisi, args.hedef)
        elif args.command == "unut":
            result = forget(args.root, args.kisi)
        elif args.command == "bagla":
            result = link(args.root, args.kisi, args.workspace_id, args.rokuos_id)
        elif args.command == "kurum-bagla":
            result = link_org(args.root, args.kurum, args.workspace_id, args.rokuos_id)
        elif args.command == "bul":
            result = {"adaylar": find(args.root, args.ad)}
        elif args.command == "liste":
            bound = links(args.root)
            orgs = org_links(args.root)
            result = {"kisiler": [dict(person, rokuos="bagli" if person["id"] in bound else "bagli-degil",
                                       rokuosKurum="" if person["kind"] == "ekip" or not person.get("org") else "bagli" if fold(person["org"]) in orgs else "bagli-degil")
                                  for person in everyone(args.root)], "rokuosEksik": unbound(args.root)}
        else:
            render(args.root)
            result = {"kisi": len(everyone(args.root))}
    except (ValueError, OSError) as error:
        print(json.dumps({"hata": str(error)}, ensure_ascii=False), file=sys.stderr)
        return 2
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
