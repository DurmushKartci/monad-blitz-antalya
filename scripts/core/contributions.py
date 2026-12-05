#!/usr/bin/env python3
"""Contributor onboarding and selective RokuOS reconciliation; never a network client."""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import sys
import uuid
from zoneinfo import ZoneInfo

import roku_project as p

MODES = ("shared", "per-contributor", "off")
LOG_TITLE = "## Sahiplik günlüğü"


def mode(root):
    """Projenin RokuOS kipi: ortak proje, kişisel yansı veya kapalı."""
    value = p.config(root).get("syncMode", "per-contributor")
    return value if value in MODES else "per-contributor"


def slug(value):
    if not isinstance(value, str) or not re.fullmatch(r"[a-z][a-z0-9-]{0,47}", value):
        raise ValueError("Contributor kimliği küçük harf, rakam ve tire olmalı.")
    return value


def unwrap(value):
    return value.get("data", value) if isinstance(value, dict) else value


def registry(root):
    data = p.read_json(Path(root) / "contributions/registry.json")
    if data.get("schemaVersion") != 1 or set(data) != {"schemaVersion", "contributors"} or not isinstance(data["contributors"], list):
        raise ValueError("Geçersiz contributor sicili.")
    for person in data["contributors"]:
        if set(person) != {"id", "name", "github"}:
            raise ValueError("Ortak sicilde özel veya bilinmeyen metadata var.")
        slug(person["id"])
    return data


def private_path(root, name):
    root = Path(root).resolve()
    folder = root / ".roku-local"
    path = folder / name
    if folder.is_symlink() or path.is_symlink() or not path.resolve().is_relative_to(folder):
        raise ValueError("Özel durum yolu symlink veya proje dışı olamaz.")
    if (root / ".git").exists():
        if p.git(root, "ls-files", "--", ".roku-local"):
            raise ValueError("Özel eşleme Git tarafından izleniyor; önce indeksten çıkar.")
        p.git(root, "check-ignore", "--no-index", str(path))
    folder.mkdir(mode=0o700, exist_ok=True)
    return path


def save_private(root, name, data):
    path = private_path(root, name)
    p.write_json(path, data)
    os.chmod(path, 0o600)


def active(root):
    selection = p.read_json(private_path(root, "active.json"))
    contributor = slug(selection["contributorId"])
    data = p.read_json(private_path(root, contributor + ".json"))
    if data["repoProjectId"] != p.config(root)["localProjectId"] or data["contributorId"] != contributor:
        raise ValueError("Özel bağ başka proje veya contributor'a ait.")
    if contributor not in {x["id"] for x in registry(root)["contributors"]}:
        raise ValueError("Contributor bu proje sicilinde yok.")
    return data


def save(root, data):
    save_private(root, slug(data["contributorId"]) + ".json", data)


def connection_info(connection):
    data = unwrap(connection)
    if not isinstance(data, dict) or not data.get("id") or not data.get("accountId"):
        raise ValueError("Güncel canlı connection_status sonucu gerekli.")
    identity = {"userId": p.require_uuid(data["id"]), "accountId": p.require_uuid(data["accountId"])}
    workspaces = [{"id": p.require_uuid(x["id"]), "name": x["name"], "kind": x.get("kind")}
                  for x in data.get("workspaces", []) if x.get("available") is not False]
    if not workspaces:
        raise ValueError("Erişilebilir workspace doğrulanamadı.")
    return identity, workspaces


def authenticated(root, connection, require_bound=True):
    data = active(root)
    identity, workspaces = connection_info(connection)
    if data.get("identity") and data["identity"] != identity:
        raise ValueError("Canlı kullanıcı contributor'ın özel bağındaki kullanıcı değil.")
    if require_bound:
        if data["rokuos"]["state"] != "BOUND":
            raise ValueError("Bu contributor için canlı proje bağı yok.")
        if data["rokuos"]["workspaceId"] not in {x["id"] for x in workspaces}:
            raise ValueError("Bağlı workspace artık erişilebilir değil.")
    return data, identity


def intro(root):
    data = active(root)
    contributor = data["contributorId"]
    return {"project": p.config(root)["name"], "contributor": contributor,
            "purpose": (Path(root) / "PROJECT.md").read_text(encoding="utf-8")[:2400],
            "currentState": (Path(root) / "STATUS.md").read_text(encoding="utf-8")[:2400],
            "read": ["PROJECT.md", "STATUS.md", "CONTRIBUTING.md", "AGENTS.md",
                     "tasks/README.md", "decisions/README.md", "orchestration/policies/MODELS.md"],
            "managedTasks": [{"code": m["code"], "title": m["title"], "status": m["status"]}
                             for _, m, _ in p.task_files(root) if contributor in m.get("managedBy", [])],
            "sync": data["rokuos"]["state"], "defaultTaskScope": "managed-only"}


def onboard(root, contributor, name, github=None):
    contributor = slug(contributor)
    if not isinstance(name, str) or not name.strip() or any(c in name for c in "\r\n"):
        raise ValueError("Katılımcının görünen adı gerekli.")
    if github and not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}", github):
        raise ValueError("Geçersiz GitHub kullanıcı adı.")
    with p.project_lock(root):
        if p.config(root).get("schemaVersion") != 2:
            raise ValueError("Önce mevcut şablonu migrate-v1 ile geçir.")
        listing = registry(root)
        person = {"id": contributor, "name": name, "github": github}
        old = next((x for x in listing["contributors"] if x["id"] == contributor), None)
        if old and old != person:
            raise ValueError("Mevcut contributor bilgisi farklı; başka kişinin kimliğini devralma.")
        profile = Path(root) / "contributions/people" / (contributor + ".md")
        if not old and profile.exists():
            raise ValueError("Sicilsiz mevcut contributor profili var; üzerine yazılmaz.")
        path = private_path(root, contributor + ".json")
        if not path.exists():
            save(root, {"schemaVersion": 1, "repoProjectId": p.config(root)["localProjectId"],
                        "contributorId": contributor, "identity": None,
                        "rokuos": {"state": "UNBOUND"}, "taskBindings": {}, "extraTasks": {}})
        if not old:
            listing["contributors"].append(person)
            listing["contributors"].sort(key=lambda x: x["id"])
            p.write_json(Path(root) / "contributions/registry.json", listing)
        if not profile.exists():
            p.write_text(profile,
                         f"# {name}\n\nContributor: `{contributor}`" +
                         (f" · GitHub: @{github}" if github else "") +
                         "\n\nSorumluluklar görevlerin `managedBy` alanında tutulur.\n\n[Katılım rehberi](../../CONTRIBUTING.md) · [Görevler](../../tasks/README.md)\n")
        index = ["# Contributor profilleri", "", "Ortak profil sicilidir; yeni katkıcı tanıtılırken kullanılır. Özel RokuOS bağları burada tutulmaz.",
                 "", "| Kimlik | Kişi |", "|---|---|"]
        for member in listing["contributors"]:
            index.append(f"| {member['id']} | [{p.safe_inline(member['name'])}]({member['id']}.md) |")
        index += ["", "[Katılım](../../CONTRIBUTING.md) · [Senkron](../../orchestration/protocols/rokuos-sync.md) · [Contributions](../README.md)", ""]
        p.write_text(Path(root) / "contributions/people/README.md", "\n".join(index))
        save_private(root, "active.json", {"contributorId": contributor})
    return intro(root)


def project_marker(root):
    return "roku-project:" + p.config(root)["localProjectId"]


def task_marker(root, meta):
    return project_marker(root) + ":task:" + meta["id"]


def resolve(root, connection, candidates):
    """Candidates are scoped MCP project readbacks, not an inventory of all user data."""
    _, workspaces = connection_info(connection)
    available = {x["id"] for x in workspaces}
    exact, similar = [], []
    for evidence in candidates:
        entity = unwrap(evidence["project"])
        workspace = evidence["workspaceId"]
        if workspace not in available or entity.get("kind") != "PROJECT" or entity.get("archivedAt"):
            continue
        item = {"workspaceId": workspace, "projectId": p.require_uuid(entity["id"]), "name": entity["name"]}
        if project_marker(root) in (entity.get("summary") or "").split():
            exact.append(item)
        elif entity["name"].casefold() == p.config(root)["name"].casefold():
            similar.append(item)
    exact = list({(x["workspaceId"], x["projectId"]): x for x in exact}.values())
    if len(exact) == 1:
        return {"action": "USE_EXISTING", **exact[0]}
    if exact or similar:
        return {"action": "ASK_PROJECT", "question": "Bu repo hangi mevcut RokuOS projesine bağlı?", "candidates": exact or similar}
    if mode(root) == "shared":
        return {"action": "ASK_SHARED", "workspaces": workspaces, "projectSummaryMarker": project_marker(root),
                "question": "Ortak proje ekipte daha önce açıldı mı? Açıldıysa erişim iste ve bekle "
                            "(wait-access); açılmadıysa hangi ortak workspace'te oluşturalım?"}
    return {"action": "ASK_WORKSPACE", "question": "Bu projeyi hangi RokuOS workspace'inde oluşturalım?",
            "workspaces": workspaces, "projectSummaryMarker": project_marker(root)}


def wait_access(root):
    """Ortak kip: proje başkasında açık, bu kişi henüz göremiyor. Kişisel kopya açılmaz."""
    with p.project_lock(root):
        data = active(root)
        if mode(root) != "shared":
            raise ValueError("Erişim bekleme yalnız ortak kipte anlamlıdır.")
        if data["rokuos"].get("state") == "BOUND":
            raise ValueError("Bu contributor zaten bağlı.")
        data["rokuos"] = {"state": "UNBOUND", "waiting": "access"}
        save(root, data)
        return {"contributor": data["contributorId"], "state": "erisim-bekliyor"}


def bind(root, workspace_id, project_id, category_ids, connection, project_evidence):
    with p.project_lock(root):
        data, identity = authenticated(root, connection, require_bound=False)
        _, workspaces = connection_info(connection)
        workspace_id, project_id = p.require_uuid(workspace_id), p.require_uuid(project_id)
        if workspace_id not in {x["id"] for x in workspaces}:
            raise ValueError("Hedef workspace erişilebilir değil.")
        evidence = project_evidence or {}
        entity = unwrap(evidence.get("project", {}))
        if evidence.get("workspaceId") != workspace_id or entity.get("id") != project_id or entity.get("kind") != "PROJECT" or entity.get("archivedAt"):
            raise ValueError("Hedef workspace kapsamındaki canlı PROJECT geri-okuması gerekli.")
        if project_marker(root) not in (entity.get("summary") or "").split():
            raise ValueError("Proje summary'sinde ortak repo işareti yok; önce doğru projeyi doğrula ve işareti ekle.")
        binding = {"state": "BOUND", "workspaceId": workspace_id, "projectId": project_id,
                   "categoryIds": sorted({p.require_uuid(x) for x in category_ids})}
        if not binding["categoryIds"]:
            raise ValueError("Doğrulanmış canlı kategori gerekli.")
        if data["rokuos"].get("state") == "BOUND" and data["rokuos"] != binding:
            raise ValueError("Contributor zaten başka projeye bağlı; ayrı clone/context kullan.")
        data.update(identity=identity, rokuos=binding)
        data.pop("accountMismatch", None)
        save(root, data)
        return {"contributor": data["contributorId"], **binding}


def eligible(data, meta):
    return data["contributorId"] in meta["managedBy"] or meta["id"] in data["extraTasks"]


def consent(root, code, reason=None, revoke=False):
    """Explicit user request only. No global include-all switch."""
    with p.project_lock(root):
        data = active(root)
        _, meta, _ = p.find_task(root, code)
        if revoke:
            data["extraTasks"].pop(meta["id"], None)
        else:
            if not reason or not reason.strip():
                raise ValueError("Başkasının görevünü dahil etmek için kullanıcının açık isteği gerekli.")
            data["extraTasks"][meta["id"]] = {"reason": reason, "at": datetime.now(timezone.utc).isoformat()}
        save(root, data)
        return {"task": code, "included": eligible(data, meta)}


def status(root):
    """Bu makinedeki contributor için görev başına aktarım durumu; bağlantı gerekmez.

    Ayrı bir kuyruk tutulmaz: bekleyen iş, repodaki görev ile son aktarılan görüntünün farkıdır.
    """
    data = active(root)
    sync_mode = mode(root)
    rokuos = data["rokuos"]
    if sync_mode == "off":
        base = "kapali"
    elif data.get("accountMismatch"):
        base = "baska-hesap"
    elif rokuos.get("state") != "BOUND":
        base = "erisim-bekliyor" if rokuos.get("waiting") == "access" else "bagsiz"
    else:
        base = None
    tasks, totals = [], {}
    for _, meta, body in p.task_files(root):
        if not eligible(data, meta):
            continue
        item = {"task": meta["code"], "title": meta["title"]}
        binding = data["taskBindings"].get(meta["id"])
        if meta["id"] in data.get("conflicts", {}):
            item.update(state="catisma", fields=data["conflicts"][meta["id"]])
        elif not binding:
            item.update(state="bekliyor", reason="yeni")
        else:
            values = p.snapshot(meta, body)
            pending = [k for k in values if values[k] != binding["snapshot"][k]]
            item.update(state="bekliyor", reason="degisti", fields=pending) if pending else item.update(state="aktarildi")
        if sync_mode == "off" or (base and item["state"] != "aktarildi"):
            item = {"task": item["task"], "title": item["title"], "state": base}
        totals[item["state"]] = totals.get(item["state"], 0) + 1
        tasks.append(item)
    waiting = sum(count for state, count in totals.items() if state not in ("aktarildi", "kapali"))
    return {"contributor": data["contributorId"], "mode": sync_mode,
            "connection": base or "bagli", "waiting": waiting, "totals": totals, "tasks": tasks}


def plan(root, connection):
    with p.project_lock(root):
        data = active(root)
        empty = {"contributor": data["contributorId"], "actions": [], "networkPerformed": False}
        if mode(root) == "off":
            return dict(empty, reason="kapali")
        live, _ = connection_info(connection)
        if data.get("identity") and data["identity"] != live:
            # Yanlış hesaba yazılmaz; görevler doğru hesabı ya da açık rebind'i bekler.
            if not data.get("accountMismatch"):
                data["accountMismatch"] = True
                save(root, data)
            return dict(empty, reason="baska-hesap")
        if data.pop("accountMismatch", None):
            save(root, data)
        if data["rokuos"].get("state") != "BOUND":
            return dict(empty, reason="erisim-bekliyor" if data["rokuos"].get("waiting") == "access" else "bagsiz")
        data, identity = authenticated(root, connection)
        actions = []
        for _, meta, body in p.task_files(root):
            if not eligible(data, meta):
                continue
            p.find_task(root, meta["code"])
            values = p.snapshot(meta, body)
            binding = data["taskBindings"].get(meta["id"])
            key = ":".join([identity["userId"], data["rokuos"]["workspaceId"], data["rokuos"]["projectId"], meta["id"]])
            item = {"task": meta["code"], "repoTaskId": meta["id"], "revision": meta["revision"],
                    "marker": task_marker(root, meta), "workspaceId": data["rokuos"]["workspaceId"],
                    "projectId": data["rokuos"]["projectId"], "categoryIds": data["rokuos"]["categoryIds"],
                    "requiresSingleWriter": True,
                    "clientMutationId": "roku-task-" + str(uuid.uuid5(uuid.UUID(p.config(root)["localProjectId"]), key))}
            if binding:
                item.update(action="REFRESH_THEN_RECONCILE", liveId=binding["id"], liveCode=binding["code"],
                            lastVersion=binding["version"], pendingFields=[k for k in values if values[k] != binding["snapshot"][k]])
            else:
                item.update(action="DEDUPE_THEN_LINK_OR_CREATE", sharedFields=values)
            actions.append(item)
        return {"contributor": data["contributorId"], "actions": actions, "networkPerformed": False}


def mirror(root, payload, task_code, connection):
    """Three-way field merge of one explicitly eligible task's fresh MCP readback."""
    with p.project_lock(root):
        data, _ = authenticated(root, connection)
        task = unwrap(payload)
        binding = data["rokuos"]
        if task.get("workspaceId") != binding["workspaceId"] or task.get("archivedAt") or task.get("itemType", "TASK") != "TASK":
            raise ValueError("Canlı görev yanlış workspace/tür/durumda.")
        links = task.get("contextLinks", [])
        if not any(x.get("role") == "PROJECT" and x.get("entityId") == binding["projectId"] for x in links):
            raise ValueError("Gerçek PROJECT bağı eşleşmiyor.")
        if not any(x.get("role") == "CATEGORY" and x.get("entityId") in binding["categoryIds"] for x in links):
            raise ValueError("Doğrulanmış CATEGORY bağı eşleşmiyor.")
        live_id = p.require_uuid(task["id"])
        version = task["version"]
        if type(version) is not int or version < 1 or not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]*[0-9]", task.get("code", "")):
            raise ValueError("Geçerli canlı kod/sürüm gerekli.")
        if not task_code:
            ids = [key for key, val in data["taskBindings"].items() if val["id"] == live_id]
            task_code = next((m["code"] for _, m, _ in p.task_files(root) if m["id"] in ids), None)
        path, meta, body = p.find_task(root, task_code)
        if not eligible(data, meta):
            raise ValueError("Bu contributor görevi yönetmiyor ve açık tekil izni yok.")
        old = data["taskBindings"].get(meta["id"])
        if any(k != meta["id"] and v["id"] == live_id for k, v in data["taskBindings"].items()):
            raise ValueError("Aynı canlı görev başka ortak göreve bağlı.")
        remote = {k: task.get(k) for k in ("title", "status", "priority", "descriptionMarkdown")}
        remote["descriptionMarkdown"] = remote["descriptionMarkdown"] or ""
        p.task_values(remote)
        local = p.snapshot(meta, body)
        if old:
            if old["id"] != live_id or old["code"] != task["code"]:
                raise ValueError("Canlı görev kimliği değişmiş; otomatik yeniden bağlanmaz.")
            if version < old["version"] or (version == old["version"] and remote != old["snapshot"]):
                raise ValueError("Eski sürüm veya aynı sürümde farklı canlı alanlar.")
            base = old["snapshot"]
            conflicts = [k for k in remote if local[k] != base[k] and remote[k] != base[k] and local[k] != remote[k]]
            if conflicts:
                data.setdefault("conflicts", {})[meta["id"]] = conflicts
                save(root, data)
                raise ValueError("Yerel/canlı çakışma; uzlaştır: " + ", ".join(conflicts))
            merged = {k: remote[k] if remote[k] != base[k] else local[k] for k in remote}
        else:
            if remote != local:
                raise ValueError("İlk bağlantıda ortak/canlı alanlar farklı; açık uzlaştırma gerekli.")
            merged = local
        if merged != local:
            meta.update({k: v for k, v in merged.items() if k != "descriptionMarkdown"})
            meta["revision"] += 1
            p.render_task(path, meta, merged["descriptionMarkdown"], p.task_notes(body))
        data["taskBindings"][meta["id"]] = {"id": live_id, "code": task["code"], "version": version, "snapshot": remote}
        data.get("conflicts", {}).pop(meta["id"], None)
        save(root, data)
        p._backlog(root)
        return {"task": meta["code"], "liveCode": task["code"], "version": version, "revision": meta["revision"]}


def rebind(root, connection, reason):
    """Contributor RokuOS hesabını bilerek değiştirdi: eski eşleme arşivlenir, görevler yeniden bekler.

    Eski hesaptaki canlı kayıtlara dokunulmaz; yeni hesaba hiçbir şey kendiliğinden taşınmaz.
    """
    with p.project_lock(root):
        data = active(root)
        if not reason or not reason.strip():
            raise ValueError("Hesap değişimi için kullanıcının açık isteği gerekli.")
        live, _ = connection_info(connection)
        if not data.get("identity"):
            raise ValueError("Arşivlenecek bağ yok; doğrudan bağla.")
        if data["identity"] == live:
            raise ValueError("Canlı hesap zaten bağlı olan hesap; değişim gerekmiyor.")
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        archive = f"{data['contributorId']}.archive-{stamp}.json"
        save_private(root, archive, dict(data, archivedAt=stamp, archiveReason=reason))
        released = len(data["taskBindings"])
        data.update(identity=None, rokuos={"state": "UNBOUND"}, taskBindings={})
        data.pop("accountMismatch", None)
        data.pop("conflicts", None)
        save(root, data)
        return {"contributor": data["contributorId"], "archive": ".roku-local/" + archive,
                "releasedBindings": released, "next": "resolve ve bind ile yeni hesaba bağla"}


def log_ownership(notes, line):
    """Görev notlarındaki sahiplik günlüğüne tek satır ekler; bölüm yoksa sona açar."""
    if LOG_TITLE not in notes:
        return notes.rstrip() + f"\n\n{LOG_TITLE}\n\n{line}\n"
    head, tail = notes.split(LOG_TITLE, 1)
    rest = re.search(r"\n## ", tail)
    section, after = (tail[:rest.start()], tail[rest.start():]) if rest else (tail, "")
    return head + LOG_TITLE + section.rstrip() + "\n" + line + "\n" + after


def ownership(root, code, action, target=None):
    """Görevi al, bırak veya devret. Başkasındaki görev sessizce alınmaz."""
    with p.project_lock(root):
        me = active(root)["contributorId"]
        path, meta, body = p.find_task(root, code)
        owners = list(meta["managedBy"])
        if action == "claim":
            if me in owners:
                raise ValueError("Görev zaten sende.")
            if owners:
                raise ValueError("Görev " + ", ".join(owners) + " üzerinde; almak için devir iste.")
            owners, text = [me], "aldı"
        elif me not in owners:
            raise ValueError("Bu görevi sen yönetmiyorsun.")
        elif action == "release":
            owners.remove(me)
            text = "bıraktı"
        else:
            target = slug(target)
            if target == me or target in owners:
                raise ValueError("Devir hedefi görevi zaten yönetiyor.")
            if target not in {x["id"] for x in registry(root)["contributors"]}:
                raise ValueError("Devir hedefi bu projenin contributor'ı değil.")
            owners[owners.index(me)] = target
            text = f"{target} kişisine devretti"
        when = datetime.now(ZoneInfo("Europe/Istanbul")).strftime("%Y-%m-%d %H:%M")
        meta.update(managedBy=sorted(owners), revision=meta["revision"] + 1)
        description = p.snapshot(meta, body)["descriptionMarkdown"]
        p.render_task(path, meta, description, log_ownership(p.task_notes(body), f"- {when} · {me} {text}"))
        p._backlog(root)
        return {"task": code, "managedBy": meta["managedBy"], "revision": meta["revision"]}


def migrate(root, contributor, name, connection):
    """Preserve old notes/codes; move v1 private identifiers out of tracked files."""
    contributor = slug(contributor)
    with p.project_lock(root):
        cfg = p.config(root)
        if cfg.get("schemaVersion") != 1:
            raise ValueError("Migration yalnız v1 içindir; ikinci kez uygulanmaz.")
        identity, workspaces = connection_info(connection)
        binding = cfg["rokuos"]
        if binding.get("state") == "BOUND" and binding["workspaceId"] not in {x["id"] for x in workspaces}:
            raise ValueError("Eski workspace bu kullanıcı için erişilebilir değil.")
        listing = {"schemaVersion": 1, "contributors": [{"id": contributor, "name": name, "github": None}]}
        records, mappings = [], {}
        for path, old, body in p.task_files(root):
            block = p.REMOTE_BLOCK.search(body)
            if not block or p.hashlib.sha256(block.group(1).encode()).hexdigest() != old["descriptionHash"]:
                raise ValueError("Eski görev açıklaması değiştirilmiş; migration öncesi uzlaştır.")
            meta = {k: old.get(k) for k in ("code", "title", "status", "priority")}
            meta.update(schemaVersion=2, id=str(uuid.uuid4()), managedBy=[contributor], revision=1)
            mappings[meta["id"]] = {"id": old["id"], "code": old["code"], "version": old["version"], "snapshot": p.snapshot(old, body)}
            records.append((path, meta, block.group(1), p.task_notes(body)))
        # Validate every source first. Backup is private and never part of a new clone.
        backup = {"config": cfg, "tasks": {path.name: path.read_text() for path, *_ in records}}
        save_private(root, "migration-v1-backup.json", backup)
        p.write_json(Path(root) / "contributions/registry.json", listing)
        save(root, {"schemaVersion": 1, "repoProjectId": cfg["localProjectId"], "contributorId": contributor,
                    "identity": identity, "rokuos": binding, "taskBindings": mappings, "extraTasks": {}})
        index = ["# Contributor profilleri", "", "Ortak profil sicilidir; yeni katkıcı tanıtılırken kullanılır. Özel RokuOS bağları burada tutulmaz.",
                 "", "| Kimlik | Kişi |", "|---|---|"]
        for member in listing["contributors"]:
            index.append(f"| {member['id']} | [{p.safe_inline(member['name'])}]({member['id']}.md) |")
        index += ["", "[Katılım](../../CONTRIBUTING.md) · [Senkron](../../orchestration/protocols/rokuos-sync.md) · [Contributions](../README.md)", ""]
        p.write_text(Path(root) / "contributions/people/README.md", "\n".join(index))
        save_private(root, "active.json", {"contributorId": contributor})
        for path, meta, description, notes in records:
            p.render_task(path, meta, description, notes)
        cfg.pop("rokuos")
        cfg.update(schemaVersion=2, syncMode="per-contributor")
        p.write_json(Path(root) / ".roku/project.json", cfg)
        p._backlog(root)
    return {"migrated": len(records), "contributor": contributor, "privateBackup": ".roku-local/migration-v1-backup.json"}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=p.ROOT)
    commands = parser.add_subparsers(dest="command", required=True)
    join = commands.add_parser("onboard")
    join.add_argument("--contributor", required=True)
    join.add_argument("--name", required=True)
    join.add_argument("--github")
    commands.add_parser("intro")
    resolver = commands.add_parser("resolve")
    resolver.add_argument("--connection", type=Path, required=True)
    resolver.add_argument("--projects", type=Path, required=True)
    planner = commands.add_parser("sync-plan")
    planner.add_argument("--connection", type=Path, required=True)
    commands.add_parser("sync-status")
    commands.add_parser("wait-access")
    switch = commands.add_parser("rebind")
    switch.add_argument("--connection", type=Path, required=True)
    switch.add_argument("--user-request", required=True)
    for action in ("claim", "release", "handoff"):
        owner_parser = commands.add_parser(action)
        owner_parser.add_argument("--task", required=True)
        if action == "handoff":
            owner_parser.add_argument("--to", required=True)
    for action in ("include-task", "exclude-task"):
        consent_parser = commands.add_parser(action)
        consent_parser.add_argument("--task", required=True)
        if action == "include-task":
            consent_parser.add_argument("--user-request", required=True)
    migration = commands.add_parser("migrate-v1")
    migration.add_argument("--contributor", required=True)
    migration.add_argument("--name", required=True)
    migration.add_argument("--connection", type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        if args.command == "onboard":
            result = onboard(args.root, args.contributor, args.name, args.github)
        elif args.command == "intro":
            result = intro(args.root)
        elif args.command == "resolve":
            result = resolve(args.root, p.read_json(args.connection), p.read_json(args.projects))
        elif args.command == "sync-plan":
            result = plan(args.root, p.read_json(args.connection))
        elif args.command == "sync-status":
            result = status(args.root)
        elif args.command == "wait-access":
            result = wait_access(args.root)
        elif args.command == "rebind":
            result = rebind(args.root, p.read_json(args.connection), args.user_request)
        elif args.command in ("claim", "release", "handoff"):
            result = ownership(args.root, args.task, args.command, getattr(args, "to", None))
        elif args.command == "migrate-v1":
            result = migrate(args.root, args.contributor, args.name, p.read_json(args.connection))
        else:
            result = consent(args.root, args.task, getattr(args, "user_request", None), args.command == "exclude-task")
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    except (OSError, ValueError, KeyError, TypeError, p.subprocess.CalledProcessError) as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
