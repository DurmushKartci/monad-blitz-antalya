#!/usr/bin/env python3
"""RokuOS'tan çekme: projede RokuOS tarafında açılan ya da değişen görev ve etkinlikleri repoya getirir.

Script ağa çıkmaz. `plan` agent'ın çalıştıracağı tek MCP sorgusunu verir (projeye bağlı, son bakıştan beri
güncellenen kayıtlar); agent sonucu bir dosyaya koyar, `uygula` bütün kararı verir:

- Bağlı görev RokuOS'ta değiştiyse üç yönlü birleştirilir. Durum ve öncelik iki tarafta farklı değiştiyse
  RokuOS esas alınır; başlık ya da açıklama iki tarafta farklı değiştiyse çatışma kaydedilir ve bildirilir.
- RokuOS'ta açılmış, repoda olmayan görev kendiliğinden repo görevi olur; kaydına görev işareti yazılır.
- Projeye bağlı yeni etkinlik (toplantı) ve arşivlenen görev bulgu olarak agent'a verilir.
- Kendi yazdığımız sürüm geri geldiğinde (aynı sürüm) hiçbir şey yapılmaz.

Bulgular `.roku-local/rokuos-gelen.json` içine de yazılır; hook okunmamış bulguyu yöneticinin bağlamına
kendiliğinden ekler. Böylece çekmeyi pano yaptığında da bilgi agent'a ulaşır.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import sys
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parent))
import roku_project as p  # noqa: E402
import contributions as c  # noqa: E402

STATE, INBOX = "rokuos-cekme.json", "rokuos-gelen.json"
EVERY = timedelta(minutes=30)          # çekme bundan eskiyse hatırlatılır
AUTHORITY = ("status", "priority")     # iki tarafta farklı değişirse RokuOS esas alınır (K47)
CLOSED = {"COMPLETED", "CANCELLED", "SKIPPED"}
FIELDS = ["id", "code", "itemType", "workspaceId", "title", "summary", "status", "priority", "version",
          "updatedAt", "archivedAt", "contextLinks", "startAt", "endAt"]
LIMIT = 100


def now():
    return datetime.now(timezone.utc)


def stamp(moment=None):
    return (moment or now()).isoformat(timespec="seconds")


def parse(value):
    try:
        moment = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return None


def load(root):
    try:
        return p.read_json(c.private_path(root, STATE))
    except (OSError, ValueError):
        return {}


def store(root, state):
    c.save_private(root, STATE, state)


def binding(root):
    """Etkin kişinin bağı; çekilemiyorsa (kapalı kip, bağsız, başka hesap) neden döner."""
    data = c.active(root)
    if c.mode(root) == "off":
        return data, "kapali"
    if data.get("accountMismatch"):
        return data, "baska-hesap"
    if data["rokuos"].get("state") != "BOUND":
        return data, "bagsiz"
    return data, None


def own_events(root):
    """Toplantı aktarımında bizim açtığımız etkinlikler: geri geldiklerinde yeni sayılmaz."""
    ids = set()
    for path in (Path(root) / ".roku-local/meetings").glob("*/rokuos.json"):
        try:
            if p.read_json(path).get("eventId"):
                ids.add(p.read_json(path)["eventId"])
        except (OSError, ValueError):
            continue
    return ids


def plan(root):
    data, reason = binding(root)
    if reason:
        return {"cekilecek": False, "neden": reason, "networkPerformed": False}
    state = load(root)
    rokuos = data["rokuos"]
    arguments = {"workspaceId": rokuos["workspaceId"], "context": {"kind": "PROJECT", "id": rokuos["projectId"]},
                 "fields": FIELDS, "includeArchived": True, "sort": [{"field": "updatedAt", "direction": "asc"}],
                 "limit": LIMIT, "page": 1}
    if state.get("cursor"):
        arguments["filter"] = {"field": "updatedAt", "op": "gte", "value": state["cursor"]}
    return {"cekilecek": True, "son": state.get("lastPullAt"), "ilk": not state.get("baseline"),
            "adim": {"arac": "search_tasks", "girdi": arguments,
                     "not": "meta.total sayfadakinden fazlaysa page artırılarak bütün sayfalar alınır. Görev ve etkinlik aynı "
                            "sorguda gelir (itemType)."},
            "kaydet": 'Bütün sayfaların data dizisini {"items": [...]} olarak geçici bir dosyaya yaz (repo dışı).',
            "sonraki": "python3 scripts/core/rokuos_cek.py uygula --girdi <dosya>",
            "networkPerformed": False}


def links(item, role):
    return [x.get("entityId") for x in item.get("contextLinks") or [] if x.get("role") == role]


def remote_values(item, detail):
    values = {"title": item.get("title"), "status": item.get("status"), "priority": item.get("priority"),
              "descriptionMarkdown": (detail or {}).get("descriptionMarkdown") or ""}
    p.task_values(values)
    return values


def note(kind, text, **extra):
    return {"id": str(uuid.uuid4()), "at": stamp(), "kind": kind, "text": text, **extra}


def merge_bound(root, data, meta_id, item, detail):
    """Bağlı görevin yeni canlı sürümünü repoya işler; bulguları döndürür. Kilit içinde çağrılır."""
    tie = data["taskBindings"][meta_id]
    path, meta, body = next((x for x in p.task_files(root) if x[1]["id"] == meta_id), (None, None, None))
    if path is None:
        return [note("hata", f"{tie['code']}: RokuOS'ta değişti ama repodaki görev dosyası bulunamadı.", task=tie["code"])]
    path, meta, body = p.find_task(root, meta["code"])
    remote = remote_values(item, detail)
    local, base = p.snapshot(meta, body), tie["snapshot"]
    merged, conflicts, taken = {}, [], []
    for key in remote:
        if remote[key] == base[key]:
            merged[key] = local[key]
        elif local[key] in (base[key], remote[key]):
            merged[key] = remote[key]
        elif key in AUTHORITY:
            merged[key] = remote[key]
            taken.append(f"{key}: repo {local[key]!r} yerine RokuOS {remote[key]!r}")
        else:
            conflicts.append(key)
    if conflicts:
        data.setdefault("conflicts", {})[meta_id] = conflicts
        return [note("catisma", f"{meta['code']}: RokuOS ve repo aynı alanı farklı değiştirmiş ({', '.join(conflicts)}); "
                                "proje sahibine sorup uzlaştır.", task=meta["code"], fields=conflicts)]
    changed = [k for k in merged if merged[k] != local[k]]
    if changed:
        meta.update({k: v for k, v in merged.items() if k != "descriptionMarkdown"})
        meta["revision"] += 1
        p.render_task(path, meta, merged["descriptionMarkdown"], p.task_notes(body))
    data["taskBindings"][meta_id] = dict(tie, version=item["version"], snapshot=remote)
    data.get("conflicts", {}).pop(meta_id, None)
    found = []
    if changed:
        found.append(note("guncellendi", f"{meta['code']} RokuOS'ta değişmiş; repoya işlendi: {', '.join(changed)}"
                                          + (f" (durum: {meta['status']})" if "status" in changed else "") + ".",
                          task=meta["code"], fields=changed))
    if taken:
        found.append(note("rokuos-esas", f"{meta['code']}: iki tarafta farklı değişen alanda RokuOS esas alındı — "
                                         + "; ".join(taken) + ".", task=meta["code"]))
    return found


def apply(root, payload):
    data, reason = binding(root)
    if reason:
        return {"uygulandi": False, "neden": reason}
    items = payload.get("items") if isinstance(payload, dict) else None
    if not isinstance(items, list):
        raise ValueError('Girdi {"items": [...]} biçiminde olmalı (search_tasks sonucunun data dizisi).')
    details = {k: c.unwrap(v) for k, v in (payload.get("details") or {}).items()}
    rokuos, contributor = data["rokuos"], data["contributorId"]
    marker = c.project_marker(root)
    state = load(root)
    first = not state.get("baseline")
    known_events = dict(state.get("events") or {})
    mine = own_events(root)
    by_live = {v["id"]: k for k, v in data["taskBindings"].items()}
    repo_ids = {m["id"]: m for _, m, _ in p.task_files(root)}
    found, need, create, merges, latest = [], [], [], [], state.get("cursor")
    for item in items:
        if not isinstance(item, dict) or not item.get("id") or type(item.get("version")) is not int:
            raise ValueError("Her kayıt id ve version taşımalı; sorgu plan çıktısındaki alanlarla yapılmalı.")
        if item.get("workspaceId") not in (None, rokuos["workspaceId"]) or rokuos["projectId"] not in links(item, "PROJECT"):
            continue   # başka workspace ya da proje: bu projenin kaydı değil
        if item.get("updatedAt") and (latest is None or parse(item["updatedAt"]) > parse(latest)):
            latest = item["updatedAt"]
        kind = item.get("itemType") or ("TASK" if item.get("code") else "EVENT")
        live = p.require_uuid(item["id"])
        if kind == "EVENT":
            seen = known_events.get(live)
            known_events[live] = item["version"]
            if item.get("archivedAt"):
                known_events[live] = -1
                if seen is not None and seen != -1 and not first:
                    found.append(note("etkinlik-arsiv", f"RokuOS'ta projeye bağlı etkinlik arşivlendi: {item.get('title')}.", eventId=live))
                continue
            if first or live in mine or seen is not None:
                continue   # ilk çekmede var olanlar, bizim açtıklarımız ve daha önce bildirilenler yeni sayılmaz
            when = item.get("startAt") or ""
            found.append(note("yeni-etkinlik", f"RokuOS'ta projeye bağlı yeni etkinlik: {item.get('title')} ({when[:16]}). "
                                               "Toplantıysa toplantı protokolüne göre ele al; değilse bilgi olarak not et.",
                              eventId=live, title=item.get("title"), startAt=item.get("startAt"),
                              participants=links(item, "PARTICIPANT")))
            continue
        if live in by_live:
            tie = data["taskBindings"][by_live[live]]
            if item["version"] <= tie["version"]:
                continue   # kendi yazdığımız ya da daha önce işlenmiş sürüm
            if item.get("archivedAt"):
                found.append(note("gorev-arsiv", f"{tie['code']} RokuOS'ta arşivlendi; repodan silinmedi. Proje sahibine sor.",
                                  task=tie["code"]))
                continue
            if live not in details:
                need.append({"arac": "get_task", "girdi": {"id": live, "workspaceId": rokuos["workspaceId"]}})
                continue
            merges.append((by_live[live], item, details[live]))
            continue
        summary = (item.get("summary") or "").split()
        tagged = [w for w in summary if w.startswith(marker + ":task:")]
        if tagged:
            repo_id = tagged[0].rsplit(":", 1)[-1]
            if repo_id in repo_ids and c.eligible(data, repo_ids[repo_id]):
                found.append(note("baglanacak", f"{repo_ids[repo_id]['code']} RokuOS'ta var ama bu makinede bağlı değil; "
                                                "senkron protokolüyle bağla (sync-plan).", task=repo_ids[repo_id]["code"]))
            continue   # başkasının yönettiği ortak görev ya da başka projenin işareti
        if any(w.startswith("roku-project:") for w in summary) or item.get("archivedAt"):
            continue
        if first and item.get("status") in CLOSED:
            continue   # ilk çekmede RokuOS'ta önceden kapanmış eski işler repoya taşınmaz
        if live not in details:
            need.append({"arac": "get_task", "girdi": {"id": live, "workspaceId": rokuos["workspaceId"]}})
            continue
        create.append((item, details[live]))
    if need:
        return {"uygulandi": False, "detayGerekli": need,
                "sonraki": 'Her get_task sonucunu girdi dosyasına "details": {"<id>": <sonuç>} olarak ekle ve uygula\'yı yeniden çalıştır.'}
    marks = []
    for item, detail in create:   # create_task kendi kilidini alır
        values = remote_values(item, detail)
        code = item.get("code") if item.get("code") and not any(m["code"] == item["code"] for m in repo_ids.values()) else None
        made = p.create_task(root, values["title"], [contributor], code=code, description=values["descriptionMarkdown"],
                             status=values["status"], priority=values["priority"])
        _, meta, _ = p.find_task(root, made["code"])
        repo_ids[meta["id"]] = meta
        with p.project_lock(root):
            fresh = c.active(root)
            fresh["taskBindings"][meta["id"]] = {"id": p.require_uuid(item["id"]), "code": item.get("code") or made["code"],
                                                 "version": item["version"], "snapshot": values}
            c.save(root, fresh)
        tag = c.task_marker(root, meta)
        marks.append({"task": made["code"], "arac": "update_task",
                      "girdi": {"id": item["id"], "workspaceId": rokuos["workspaceId"], "baseVersion": item["version"],
                                "summary": ((item.get("summary") or "").rstrip() + " " + tag).strip()},
                      "sonra": f"python3 scripts/core/rokuos_cek.py isaretlendi --task {made['code']} --version <yeni sürüm>"})
        found.append(note("yeni-gorev", f"RokuOS'ta açılmış görev repoya girdi: {made['code']} — {values['title']} "
                                        f"({values['status']}). Başlatmak proje sahibinin kararıdır.", task=made["code"]))
    with p.project_lock(root):
        data = c.active(root)
        for meta_id, item, detail in merges:
            if meta_id in data["taskBindings"]:
                found += merge_bound(root, data, meta_id, item, detail)
        c.save(root, data)
        if create or any(f["kind"] == "guncellendi" for f in found):
            p._backlog(root)
        # Kayıt gelmediyse imleç çekme anına (birkaç dakika payla) ilerler; aynı kayıt yeniden gelirse sürümden tanınır.
        latest = latest or stamp(now() - timedelta(minutes=5))
        state.update(cursor=latest, baseline=True, lastPullAt=stamp(), events=known_events, contributor=contributor)
        store(root, state)
        if found:
            remember(root, found, delivered=True)
    return {"uygulandi": True, "ilk": first, "bulgular": [f["text"] for f in found], "isaretYaz": marks,
            "commit": bool(create or any(f["kind"] in ("guncellendi", "rokuos-esas") for f in found))}


def marked(root, code, version):
    """Agent yeni görevin RokuOS kaydına işareti yazdı: sürüm ilerledi, bu değişiklik geri gelince yeni sayılmaz."""
    if type(version) is not int or version < 1:
        raise ValueError("Geçerli sürüm gerekli.")
    with p.project_lock(root):
        data = c.active(root)
        _, meta, _ = p.find_task(root, code)
        tie = data["taskBindings"].get(meta["id"])
        if not tie or version < tie["version"]:
            raise ValueError("Bu görevin bağı yok ya da sürüm geride.")
        tie["version"] = version
        c.save(root, data)
        return {"task": code, "version": version}


def remember(root, found, delivered=False):
    """Bulgular Git dışı gelen kutusuna yazılır; teslim edilmemiş olanı hook yöneticiye verir."""
    path = c.private_path(root, INBOX)
    try:
        rows = p.read_json(path)
    except (OSError, ValueError):
        rows = []
    rows = (rows if isinstance(rows, list) else []) + [dict(f, delivered=delivered) for f in found]
    c.save_private(root, INBOX, rows[-200:])


def undelivered(root):
    """Hook için: teslim edilmemiş bulguların metni (teslim edildi işaretlenir); yoksa None."""
    path = Path(root) / ".roku-local" / INBOX
    if not path.is_file():
        return None
    with p.project_lock(root):
        rows = p.read_json(path)
        fresh = [r for r in rows if isinstance(r, dict) and not r.get("delivered")]
        if not fresh:
            return None
        for row in fresh:
            row["delivered"] = True
        c.save_private(root, INBOX, rows)
    return "\n".join(["RokuOS'tan gelen (çekme bunu buldu; ele al):"] + [f"- {r.get('text', '')}" for r in fresh[:20]])


def due(root, remind=False):
    """Çekme zamanı geldiyse hatırlatma satırı; aynı satır yarım saatte bir kez verilir."""
    try:
        _, reason = binding(root)
    except (OSError, ValueError, KeyError):
        return None
    if reason:
        return None
    state = load(root)
    last, told = parse(state.get("lastPullAt")), parse(state.get("remindedAt"))
    if last and now() - last < EVERY:
        return None
    if remind and told and now() - told < EVERY:
        return None
    if remind:
        state["remindedAt"] = stamp()
        store(root, state)
    return ("RokuOS'tan çekme zamanı" + (f" (son: {state['lastPullAt'][:16]})" if last else " (hiç çekilmedi)")
            + ": `python3 scripts/core/rokuos_cek.py plan` → verdiği tek sorguyu çalıştır → `uygula --girdi <dosya>`.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--root", type=Path, default=p.ROOT)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("plan", help="Çalıştırılacak tek MCP sorgusunu yaz.")
    run = commands.add_parser("uygula", help="Sorgu sonucunu repoya işle.")
    run.add_argument("--girdi", type=Path, required=True)
    done = commands.add_parser("isaretlendi", help="Yeni görevin RokuOS kaydına işaret yazıldı; sürümü kaydet.")
    done.add_argument("--task", required=True)
    done.add_argument("--version", type=int, required=True)
    commands.add_parser("durum", help="Son çekme ve çekme zamanı.")
    args = parser.parse_args(argv)
    try:
        if args.command == "plan":
            result = plan(args.root)
        elif args.command == "uygula":
            result = apply(args.root, p.read_json(args.girdi))
        elif args.command == "isaretlendi":
            result = marked(args.root, args.task, args.version)
        else:
            state = load(args.root)
            result = {"son": state.get("lastPullAt"), "imlec": state.get("cursor"), "hatirlatma": due(args.root)}
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
