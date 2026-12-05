#!/usr/bin/env python3
"""RokuOS çalışma oturumu: proje görevleri üzerinde çalışılırken oturum açılır, görevler oturumda güncellenir, iş
bitince ya da proje sahibi uzaklaşınca oturum kapanır. Ağ istemcisi değildir: ne yapılacağını söyler, agent RokuOS
araçlarıyla yapar ve geri okuduğunu `kaydet` ile bildirir.

Kurallar:
- Oturum yalnız bu makinedeki contributor'ın RokuOS'a bağlı, onun yönettiği görevleri için açılır; görev önce
  senkronla canlıya aktarılmış olmalıdır.
- Proje sahibinin zaten açık bir oturumu varsa ikincisi açılmaz; görevler o oturuma eklenir ve o oturum bu projeden
  kapatılmaz (`owned` yalnız bu projenin açtığı oturumdur).
- Oturum, içinde başka projenin etkin görevi varken kapatılmaz; yalnız bu projenin görevleri çıkarılır.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import sys
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parent))
import contributions as c  # noqa: E402
import roku_project as p  # noqa: E402

STATE = "calisma.json"
IDLE_SECONDS = 30 * 60
# Repo görev durumu → oturumdaki görevin karşılığı. Listede olmayan durum (BACKLOG, PLANNED, PAUSED) görevi oturumdan çıkarır.
CLOSING = {"COMPLETED": "COMPLETED", "DEFERRED": "DEFERRED", "CANCELLED": "CANCELLED", "SKIPPED": "CANCELLED"}
FINISH_WORDS = re.compile(r"bugünlük bu kadar|bu günlük bu kadar|(?:çalışma(?:yı)?|oturumu?|mesaiyi?)\s+(?:bitir|kapat|sonlandır)|"
                          r"çalışmayı bitirdim|mesaiyi bitirdim|paydos", re.I)
PAUSE_WORDS = re.compile(r"molaya (?:çıkıyorum|gidiyorum)|mola veriyorum|ara veriyorum|biraz ara(?:ya)? (?:çıkıyorum|veriyorum)", re.I)


def now_utc():
    return datetime.now(timezone.utc)


def parse_time(value):
    try:
        moment = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return None


def load(root):
    path = c.private_path(root, STATE)
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def store(root, data):
    c.save_private(root, STATE, data)


def our_tasks(root, data):
    """Bu contributor'ın yönettiği görevler: repo durumu ve (aktarıldıysa) canlı kimliği."""
    rows = []
    for _, meta, _ in p.task_files(root):
        if not c.eligible(data, meta):
            continue
        binding = data["taskBindings"].get(meta["id"])
        rows.append({"task": meta["code"], "title": meta["title"], "status": meta["status"],
                     "liveId": binding["id"] if binding else None})
    return rows


def blocked(root, data):
    """Oturum açılamıyorsa nedeni; açılabiliyorsa None."""
    if c.mode(root) == "off":
        return "kapali"
    if data.get("accountMismatch"):
        return "baska-hesap"
    if data["rokuos"].get("state") != "BOUND":
        return "bagsiz"
    return None


def plan(root, at=None):
    """Şimdi yapılması gereken oturum adımı. Yalnız okur; durum değiştirmez."""
    data = c.active(root)
    reason = blocked(root, data)
    state = load(root)
    if reason:
        return {"action": "NONE", "reason": reason, "networkPerformed": False}
    at = at or now_utc()
    workspace = data["rokuos"]["workspaceId"]
    tasks = our_tasks(root, data)
    working = [t for t in tasks if t["status"] == "IN_PROGRESS" and t["liveId"]]
    unsynced = [t["task"] for t in tasks if t["status"] == "IN_PROGRESS" and not t["liveId"]]
    session = state.get("session")
    result = {"workspaceId": workspace, "networkPerformed": False}
    if unsynced:
        result["unsynced"] = unsynced  # önce senkron: görev canlıda yoksa oturuma eklenemez
    if not session:
        if working:
            result.update(action="START", activateTaskIds=[t["liveId"] for t in working],
                          tasks=[t["task"] for t in working])
        else:
            result.update(action="NONE", reason="calisilan-gorev-yok")
    else:
        result.update(sessionId=session["id"], sessionCode=session.get("code"), baseVersion=session.get("version"),
                      owned=bool(session.get("owned")))
        inside = set(session.get("active", []))
        activate, deactivate, statuses = [], [], []
        for t in tasks:
            if not t["liveId"]:
                continue
            if t["status"] == "IN_PROGRESS" and t["liveId"] not in inside:
                activate.append({"taskId": t["liveId"], "workspaceId": workspace, "task": t["task"]})
            elif t["liveId"] in inside and t["status"] in CLOSING:
                statuses.append({"taskId": t["liveId"], "status": CLOSING[t["status"]], "task": t["task"]})
            elif t["liveId"] in inside and t["status"] != "IN_PROGRESS":
                deactivate.append({"taskId": t["liveId"], "task": t["task"]})
        steps = {k: v for k, v in (("activate", activate), ("deactivate", deactivate), ("taskStatus", statuses)) if v}
        foreign = int(session.get("foreign", 0))
        asked = state.get("ownerAsked")
        if asked == "finish":
            result.update(action="FINISH", why="sahip-istedi", **steps)
        elif asked == "pause" and session.get("state") == "ACTIVE":
            result.update(action="PAUSE", why="sahip-istedi")
        elif session.get("idleSince") and session.get("owned"):
            result.update(action="FINISH", why="uzaklasti", idleSince=session["idleSince"], **steps)
        elif session.get("state") == "BREAK" and session.get("owned") and state.get("ownerBack"):
            result.update(action="RESUME", **steps)
        elif not working and session.get("owned") and not foreign:
            result.update(action="FINISH", why="is-bitti", **steps)
        elif not working and steps:
            result.update(action="RELEASE", why="baska-oturum" if not session.get("owned") else "baska-proje-gorevi", **steps)
        elif steps:
            result.update(action="UPDATE", **steps)
        else:
            result.update(action="NONE", reason="guncel")
        if result["action"] == "FINISH" and foreign and asked != "finish":
            # Başka projenin görevi hâlâ oturumda: oturum açık kalır, yalnız bu projenin görevleri çıkar.
            result.update(action="RELEASE", why="baska-proje-gorevi")
    updates = [{"task": t, "kind": "PROGRESS", "progress": None, "note": "başladı: ne yapılacağı"}
               for t in result.get("tasks", [])]
    updates += [{"task": x["task"], "kind": "PROGRESS", "progress": None, "note": "başladı: ne yapılacağı"} for x in result.get("activate", [])]
    updates += [{"task": x["task"], "kind": "PROGRESS" if x["status"] == "COMPLETED" else "NOTE",
                 "progress": 100 if x["status"] == "COMPLETED" else None,
                 "note": "bitti: ne teslim edildi, kanıtı" if x["status"] == "COMPLETED" else "neden ertelendi ya da bırakıldı"}
                for x in result.get("taskStatus", [])]
    if updates:
        result["taskUpdates"] = updates  # add_task_update: görevin İlerleme günlüğü bu adımla birlikte yazılır
    fingerprint = json.dumps({k: v for k, v in result.items() if k != "networkPerformed"}, sort_keys=True, ensure_ascii=False)
    result["fingerprint"] = hashlib.sha256(fingerprint.encode()).hexdigest()[:16]
    key = ":".join([data["contributorId"], str(state.get("epoch", 0)), result["action"], result["fingerprint"]])
    result["clientMutationId"] = "roku-calisma-" + str(uuid.uuid5(uuid.UUID(p.config(root)["localProjectId"]), key))
    result["postponed"] = state.get("postponed") == result["fingerprint"]
    return result


def record(root, payload, opened=False):
    """Agent'ın canlı oturumu geri okuduğu sonuç (`get_current_work_session` ya da oturum aracının cevabı)."""
    with p.project_lock(root):
        data = c.active(root)
        state = load(root)
        live = c.unwrap(payload)
        if isinstance(live, dict) and "workSession" in live:
            live = live["workSession"]
        if isinstance(live, dict) and isinstance(live.get("session"), dict):
            live = live["session"]
        ended = not isinstance(live, dict) or not live.get("id") or live.get("state") in ("FINISHED", "ABANDONED")
        ours = {t["liveId"] for t in our_tasks(root, data) if t["liveId"]}
        if not ended:
            p.require_uuid(live["id"])
            version = live.get("version")
            if type(version) is not int or version < 1:
                raise ValueError("Geçerli oturum sürümü gerekli.")
            active_ids = [t.get("taskId") for t in live.get("activeTasks", []) if t.get("taskId")]
            held = [x for x in live.get("heldTaskIds", []) if x]
            previous = state.get("session") or {}
            same = previous.get("id") == live["id"]
            owned = opened or (same and previous.get("owned", False))
            mine = [x for x in active_ids + held if x in ours]
            foreign = len([x for x in active_ids + held if x not in ours])
            if not mine and not opened and (not owned or foreign):
                # Proje sahibinin kendi ya da başka projenin de kullandığı oturum; bu projenin görevi kalmadı, bağ bırakılır.
                ended = True
            else:
                state["session"] = {"id": live["id"], "code": live.get("code"), "version": version,
                                    "state": live.get("state"), "owned": owned, "active": mine,
                                    "foreign": foreign,
                                    "startedAt": live.get("startedAt"),
                                    "idleSince": previous.get("idleSince") if same and live.get("state") == "ACTIVE" else None}
                if live.get("state") == "ACTIVE":
                    state.pop("ownerBack", None)
                if state.get("ownerAsked") == "pause" and live.get("state") == "BREAK":
                    state.pop("ownerAsked", None)
        if ended:
            state.pop("session", None)
            state.pop("ownerAsked", None)
            state.pop("ownerBack", None)
            state["epoch"] = int(state.get("epoch", 0)) + 1
        state.pop("postponed", None)
        state["lastSeen"] = now_utc().isoformat()
        store(root, state)
        session = state.get("session")
        return {"session": session and {k: session[k] for k in ("code", "state", "owned", "active", "foreign")},
                "closed": ended}


def postpone(root, reason):
    """Plan şimdi uygulanamıyor (RokuOS erişimi yok, yetki yok); aynı plan için tekrar hatırlatılmaz."""
    if not reason or not reason.strip():
        raise ValueError("Neden gerekli.")
    with p.project_lock(root):
        current = plan(root)
        state = load(root)
        state["postponed"] = current["fingerprint"]
        state["postponedReason"] = reason.strip()[:200]
        store(root, state)
        return {"postponed": current["action"], "reason": state["postponedReason"]}


# ---- Hook tarafı: ağ yok, yalnız yerel kayıt ------------------------------------------------

def arrive(root, prompt="", at=None):
    """Proje sahibi yazdı ya da oturum başladı: uzaklaşma, bitirme ya da mola isteği kaydedilir; söylenecek satır döner."""
    data = c.active(root)
    if blocked(root, data):
        return None
    at = at or now_utc()
    state = load(root)
    session = state.get("session")
    changed = False
    if session:
        last = parse_time(state.get("lastSeen"))
        if last and (at - last).total_seconds() > IDLE_SECONDS and session.get("owned") and session.get("state") == "ACTIVE" \
                and not session.get("idleSince"):
            session["idleSince"] = last.isoformat()
            changed = True
        if FINISH_WORDS.search(prompt or ""):
            state["ownerAsked"] = "finish"
            changed = True
        elif PAUSE_WORDS.search(prompt or ""):
            state["ownerAsked"] = "pause"
            changed = True
        elif prompt and session.get("state") == "BREAK" and session.get("owned"):
            state["ownerBack"] = True
            changed = True
    if prompt or session:
        state["lastSeen"] = at.isoformat()
        changed = True
    if changed:
        store(root, state)
    return reminder(root)


def seen(root, at=None):
    """Tur bitti: proje sahibinin son gördüğü an. Uzaklaşma bir sonraki mesajda bundan ölçülür."""
    state = load(root)
    if state.get("session"):
        state["lastSeen"] = (at or now_utc()).isoformat()
        store(root, state)


def local_time(value):
    moment = parse_time(value)
    return moment.astimezone().strftime("%H:%M") if moment else "?"


def reminder(root):
    """Hook'un yöneticiye ekleyeceği tek satır; yapılacak bir şey yoksa None."""
    current = plan(root)
    if current["action"] in ("NONE",) or current["postponed"]:
        return None
    what = {
        "START": "çalışılan görev var ama RokuOS'ta çalışma oturumu açık değil",
        "UPDATE": "görev durumları değişti; oturumdaki görevler güncellenecek",
        "PAUSE": "proje sahibi mola verdiğini söyledi; oturum molaya alınacak",
        "RESUME": "proje sahibi moladan döndü; oturum sürdürülecek",
        "RELEASE": "bu projenin oturumdaki işi bitti; görevler oturumdan çıkarılacak (oturum açık kalır)",
    }.get(current["action"])
    if current["action"] == "FINISH":
        what = {"sahip-istedi": "proje sahibi çalışmayı bitirdiğini söyledi; oturum kapatılacak",
                "is-bitti": "projede sürmekte olan görev kalmadı; oturum kapatılacak",
                "uzaklasti": f"proje sahibi {local_time(current.get('idleSince'))}'den beri uzaktaydı; oturum kapatılacak "
                             "ve kapanış saatine bu ara da girdiği ona söylenecek"}.get(current.get("why"))
    return (f"RokuOS çalışma oturumu: {what}. `python3 scripts/core/calisma.py plan` çıktısını "
            "orchestration/protocols/rokuos-sync.md#çalışma-oturumu kuralıyla uygula ve sonucu `calisma.py kaydet` ile bildir; "
            "RokuOS erişilemiyorsa `calisma.py ertele --neden \"…\"` yaz ve devam et.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--root", type=Path, default=p.ROOT)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("plan", help="Şimdi yapılacak oturum adımı.")
    save = commands.add_parser("kaydet", help="Canlı oturumun geri okumasını kaydet.")
    save.add_argument("--input", type=Path, required=True, help="get_current_work_session ya da oturum aracının JSON sonucu.")
    save.add_argument("--acti", action="store_true", help="Oturumu bu proje az önce açtı (WORK_SESSION_ALREADY_ACTIVE değil).")
    later = commands.add_parser("ertele", help="Plan şimdi uygulanamıyor; aynı plan için tekrar hatırlatma.")
    later.add_argument("--neden", required=True)
    commands.add_parser("durum", help="Yerel oturum kaydı.")
    args = parser.parse_args(argv)
    try:
        if args.command == "plan":
            result = plan(args.root)
        elif args.command == "kaydet":
            result = record(args.root, p.read_json(args.input), args.acti)
        elif args.command == "ertele":
            result = postpone(args.root, args.neden)
        else:
            state = load(args.root)
            result = {k: state.get(k) for k in ("session", "lastSeen", "ownerAsked", "postponedReason")}
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
