#!/usr/bin/env python3
"""Atomic coordination for independent manager processes on one machine."""
from __future__ import annotations

import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path, PurePosixPath
import re
import sqlite3
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'core'))
from roku_project import ROOT, config, read_json, require_uuid


@contextmanager
def transaction(root, state_dir=None):
    identity = require_uuid(config(root)["localProjectId"])
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "core"))
    import konum
    base = Path(state_dir) if state_dir else konum.state_base(root)
    folder = base / identity
    folder.mkdir(parents=True, exist_ok=True, mode=0o700)
    connection = sqlite3.connect(folder / "coordination.sqlite3", timeout=20)
    connection.row_factory = sqlite3.Row
    connection.executescript("""
        CREATE TABLE IF NOT EXISTS managers(id TEXT PRIMARY KEY, model TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS lanes(
          id TEXT PRIMARY KEY, manager TEXT NOT NULL, task TEXT NOT NULL,
          workspace TEXT NOT NULL, scopes TEXT NOT NULL, state TEXT NOT NULL);
    """)
    if "contributor" not in {row["name"] for row in connection.execute("PRAGMA table_info(lanes)")}:
        connection.execute("ALTER TABLE lanes ADD COLUMN contributor TEXT NOT NULL DEFAULT ''")
    if "plan" not in {row["name"] for row in connection.execute("PRAGMA table_info(lanes)")}:
        connection.execute("ALTER TABLE lanes ADD COLUMN plan TEXT NOT NULL DEFAULT ''")
    try:
        connection.execute("BEGIN IMMEDIATE")
        yield connection
        connection.commit()
    except BaseException:
        connection.rollback()
        raise
    finally:
        connection.close()


def register(root, manager, model, state_dir=None):
    allowed = read_json(Path(root) / "orchestration/policies/models.json")["managerModels"]
    if model not in allowed:
        raise ValueError("Yönetici modeli kullanıcı politikasında yok.")
    with transaction(root, state_dir) as db:
        old = db.execute("SELECT model FROM managers WHERE id=?", (manager,)).fetchone()
        if old and old["model"] != model:
            raise ValueError("Aynı yönetici kimliği farklı modelle yeniden kullanılamaz.")
        db.execute("INSERT OR IGNORE INTO managers VALUES(?,?)", (manager, model))
    return {"manager": manager, "model": model}


def owned_scope(value, workspace):
    workspace = Path(workspace).resolve()
    value = value.removesuffix("/**").rstrip("/")
    path = PurePosixPath(value)
    if not value or not path.parts or path.is_absolute() or ".." in path.parts or any(x in value for x in "*?["):
        raise ValueError("Kapsam proje içi açık dosya/dizin yolu olmalı; genel glob kullanma.")
    if path.parts[0] == ".git":
        raise ValueError("Git metadata'sı görev kapsamı olamaz.")
    actual = (workspace / value).resolve()
    if not actual.is_relative_to(workspace):
        raise ValueError("Kapsam symlink üzerinden çalışma alanı dışına çıkıyor.")
    canonical = actual.relative_to(workspace)
    if not canonical.parts or canonical.parts[0] == ".git":
        raise ValueError("Workspace kökü/Git metadata kapsamı kabul edilmiyor.")
    return canonical.as_posix()


def overlap(left, right):
    return left == right or left.startswith(right + "/") or right.startswith(left + "/")


def current_contributor(root):
    """Bu makinede seçili contributor; katılım yapılmamışsa boş."""
    try:
        path = Path(root) / ".roku-local/active.json"
        return str(read_json(path)["contributorId"]) if path.is_file() and not path.is_symlink() else ""
    except (OSError, ValueError, KeyError, TypeError):
        return ""


MAX_ACTIVE_LANES = 2  # iş akışındaki "aynı anda en çok iki worker" sınırının varsayılanı
LANE_CEILING = 4      # proje ayarı bundan yükseğe çıkamaz


def lane_limit(root):
    """Aynı anda açık olabilecek lane sayısı: `.roku/project.json` → `maxActiveLanes` (1–4), yoksa 2."""
    try:
        value = config(root).get("maxActiveLanes")
    except (OSError, ValueError, AttributeError):
        return MAX_ACTIVE_LANES
    return value if type(value) is int and 1 <= value <= LANE_CEILING else MAX_ACTIVE_LANES


def claim(root, lane, manager, task, workspace, scopes, state_dir=None, plan=None):
    if plan and (not re.fullmatch(r"P-[0-9]{2,}-[a-z0-9]+(?:-[a-z0-9]+)*", plan)
                 or not (Path(root) / "plans" / (plan + ".html")).is_file()):
        raise ValueError("Lane'in bağlanacağı plan bulunamadı.")
    if plan:
        # Plana bağlı iş ancak proje sahibinin panodan, planın şu anki içeriğine verdiği onayla başlar.
        sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "core"))
        import kapi
        problem = kapi.plan_approval(Path(root).resolve(), plan)
        if problem:
            raise ValueError(problem)
    workspace = Path(workspace).resolve()
    if not workspace.is_dir():
        raise ValueError("Workspace mevcut bir klasör olmalı.")
    project = config(root)
    if not (workspace / ".roku/project.json").is_file() or config(workspace)["localProjectId"] != project["localProjectId"]:
        raise ValueError("Workspace başka bir proje kimliğine ait.")
    from roku_project import task_files
    if not any(meta["code"] == task for _, meta, _ in task_files(root)):
        raise ValueError("Lane için ortak proje görevü gerekli.")
    if not plan:
        # Büyük iş plansız başlamaz: görev `buyuk` açıldıysa lane bir plana bağlanmak zorundadır.
        sizes = [meta.get("size") for _, meta, _ in task_files(root) if meta["code"] == task]
        if sizes and sizes[0] == "buyuk":
            raise ValueError("Büyük iş plansız başlamaz: önce planı yaz ve onaylat, sonra lane'i plana bağla (`claim --plan <plan-kodu>`).")
    scopes = sorted({owned_scope(x, workspace) for x in scopes})
    with transaction(root, state_dir) as db:
        if not db.execute("SELECT 1 FROM managers WHERE id=?", (manager,)).fetchone():
            raise ValueError("Yönetici önce kaydedilmeli.")
        active = db.execute("SELECT * FROM lanes WHERE state != 'released'").fetchall()
        limit = lane_limit(root)
        if len(active) >= limit and not any(row["id"] == lane for row in active):
            # Sınırın aşılması ya fazla iş koludur ya da biten lane'in bırakılmadığını gösterir. Sınır proje ayarıdır (maxActiveLanes).
            raise ValueError(f"Aynı anda en çok {limit} açık lane olabilir; açık olanlar: "
                             + ", ".join(row["id"] for row in active) + ". Biten lane'i önce bırak (`release`).")
        for row in active:
            if row["id"] == lane:
                raise ValueError("Lane zaten sahiplenilmiş.")
            if row["workspace"] == str(workspace) and any(
                    overlap(a, b) for a in scopes for b in json.loads(row["scopes"])):
                raise ValueError(f"Aynı workspace'te yazma kapsamı çakışıyor: {row['id']}")
        contributor = current_contributor(root)
        db.execute("DELETE FROM lanes WHERE id=? AND state='released'", (lane,))   # bırakılmış lane'in adı yeniden kullanılabilir
        db.execute("INSERT INTO lanes(id, manager, task, workspace, scopes, state, contributor, plan) VALUES(?,?,?,?,?,?,?,?)",
                   (lane, manager, task, str(workspace), json.dumps(scopes), "active", contributor, plan or ""))
    return {"lane": lane, "manager": manager, "task": task, "scopes": scopes, "contributor": contributor,
            "plan": plan or None}


def release(root, lane, manager, state_dir=None):
    with transaction(root, state_dir) as db:
        count = db.execute("UPDATE lanes SET state='released' WHERE id=? AND manager=? AND state='active'",
                           (lane, manager)).rowcount
        if not count:
            raise ValueError("Aktif lane bulunamadı veya başka yöneticiye ait.")
    return {"lane": lane, "state": "released"}


def snapshot(root, state_dir=None):
    with transaction(root, state_dir) as db:
        return {name: [dict(row) for row in db.execute(f"SELECT * FROM {name}")]
                for name in ("managers", "lanes")}


def swept(root):
    """Yönetici lane açıp kapatırken eski ağaçlar da temizlenir; temizlik hatası asıl işi bozmaz."""
    try:
        import worktrees
        return [{"name": x["name"], "sizeKb": x["sizeKb"], "branchDeleted": x["branchDeleted"]}
                for x in worktrees.sweep(root)["removed"]]
    except Exception:
        return []


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    sub = parser.add_subparsers(dest="command", required=True)
    reg = sub.add_parser("manager")
    reg.add_argument("--id", required=True)
    reg.add_argument("--model", required=True)
    lane = sub.add_parser("claim")
    lane.add_argument("--lane", required=True)
    lane.add_argument("--manager", required=True)
    lane.add_argument("--task", required=True)
    lane.add_argument("--workspace", type=Path, required=True)
    lane.add_argument("--scope", action="append", required=True)
    lane.add_argument("--plan", help="Lane bir planın parçasıysa plan kodu; ağaç plan bitene kadar silinmez.")
    rel = sub.add_parser("release")
    rel.add_argument("--lane", required=True)
    rel.add_argument("--manager", required=True)
    sub.add_parser("status")
    args = parser.parse_args()
    try:
        if args.command == "manager":
            result = register(args.root, args.id, args.model)
        elif args.command == "claim":
            result = claim(args.root, args.lane, args.manager, args.task, args.workspace, args.scope, plan=args.plan)
            result["worktreesRemoved"] = swept(args.root)
        elif args.command == "release":
            result = release(args.root, args.lane, args.manager)
            result["worktreesRemoved"] = swept(args.root)
        else:
            result = snapshot(args.root)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    except (OSError, ValueError, sqlite3.Error) as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
