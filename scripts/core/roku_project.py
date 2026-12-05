#!/usr/bin/env python3
"""Roku Project: live-record mirrors, record scaffolding and local validation."""
from __future__ import annotations

import argparse
from contextlib import contextmanager
import fcntl
from fnmatch import fnmatchcase
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
import uuid
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from scripts.izleme.bilgi_grafi import build_graph, markdown_links, IGNORED, is_ignored, project_ignores
TASK_MARKER = re.compile(r"\A<!-- roku-task (\{[^\n]+\}) -->\n")
SIZES = {"kucuk": "küçük", "normal": "normal", "buyuk": "büyük"}
SMALL = {"maxFiles": 5, "maxLines": 150}
# Bu yollara dokunan iş hiçbir koşulda küçük sayılmaz. Proje listeyi genişletir, daraltamaz.
SENSITIVE = [
    "*auth*", "*login*", "*password*", "*parola*", "*permission*", "*yetki*", "*payment*", "*billing*", "*odeme*",
    ".env*", "*/.env*", "*.pem", "*.key", "*secret*", "*credential*",
    "*migration*", "*.sql", "*schema.prisma",
    "package.json", "*/package.json", "*lock.json", "*.lock", "*lock.yaml", "requirements*.txt", "*/requirements*.txt",
    "pyproject.toml", "*/pyproject.toml", "Cargo.toml", "*/Cargo.toml", "go.mod", "go.sum", "*/go.mod", "*/go.sum", "Gemfile*",
    ".github/*", "Dockerfile*", "*/Dockerfile*", "docker-compose*", "*.tf", "vercel.json", "*/vercel.json",
    ".claude/*", ".codex/*", "scripts/core/hook.py",
    # Görünür arayüz: stil ve tasarım dosyaları normal yoldan ve tasarım hakeminden geçer.
    "*.css", "*.scss", "*.sass", "*.less", "design/*",
]
RECORD_PATHS = ("orchestration/testler/", "orchestration/briefs/", "orchestration/runs/", "orchestration/integration/", "tasks/")
REMOTE_BLOCK = re.compile(r"<!-- rokuos:start -->\n(.*?)\n<!-- rokuos:end -->", re.S)


def git(root, *args):
    return subprocess.run(["git", "-C", str(root), *args], check=True,
                          capture_output=True, text=True).stdout.strip()


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def write_text(path, content):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp = tempfile.mkstemp(prefix=".roku-write-", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            stream.write(content)
        os.replace(temp, path)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)


def write_json(path, data):
    write_text(path, json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def require_uuid(value):
    return str(uuid.UUID(str(value)))


def safe_inline(value):
    return str(value).replace("\n", " ").replace("\r", " ").replace("|", "\\|")


def config(root):
    return read_json(Path(root) / ".roku/project.json")


def _state_base(root):
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import konum
    return konum.state_base(root)


@contextmanager
def project_lock(root):
    base = _state_base(root)
    folder = base / require_uuid(config(root)["localProjectId"])
    folder.mkdir(parents=True, exist_ok=True, mode=0o700)
    with (folder / "task-sync.lock").open("a") as handle:
        fcntl.flock(handle, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(handle, fcntl.LOCK_UN)


def bind(root, workspace_id, project_id, category_ids, connection=None, project_evidence=None):
    from contributions import bind as contributor_bind
    return contributor_bind(root, workspace_id, project_id, category_ids, connection, project_evidence)


def task_files(root):
    result = []
    for path in sorted((Path(root) / "tasks").glob("*.md")):
        text = path.read_text(encoding="utf-8")
        match = TASK_MARKER.match(text)
        if match:
            result.append((path, json.loads(match.group(1)), text))
    return result


def find_task(root, code):
    matches = [item for item in task_files(root) if item[1]["code"] == code]
    if len(matches) != 1:
        raise ValueError("Tekil ortak görev kodu bulunamadı.")
    path, meta, body = matches[0]
    if meta.get("schemaVersion") != 2:
        raise ValueError("Önce contributor migration uygulanmalı.")
    block = REMOTE_BLOCK.search(body)
    if not block or hashlib.sha256(block.group(1).encode()).hexdigest() != meta["descriptionHash"]:
        raise ValueError("Yönetilen açıklama değişmiş veya sınırları bozuk; revise-task ile uzlaştır.")
    return path, meta, body


def snapshot(meta, body):
    return {**{k: meta.get(k) for k in ("title", "status", "priority")},
            "descriptionMarkdown": REMOTE_BLOCK.search(body).group(1)}


def task_values(values):
    if not isinstance(values.get("title"), str) or not values["title"].strip():
        raise ValueError("Görev başlığı gerekli.")
    if values.get("status") not in {"BACKLOG", "PLANNED", "IN_PROGRESS", "PAUSED", "WAITING", "TESTING", "COMPLETED", "DEFERRED", "SKIPPED", "CANCELLED"}:
        raise ValueError("Geçersiz görev durumu.")
    priority = values.get("priority")
    if priority is not None and (type(priority) is not int or not 0 <= priority <= 100):
        raise ValueError("Öncelik 0–100 olmalı.")
    if not isinstance(values.get("descriptionMarkdown", ""), str) or "<!-- rokuos:" in values.get("descriptionMarkdown", ""):
        raise ValueError("Açıklama ayrılmış senkron işaretlerini içeriyor.")


def render_task(path, meta, description, notes=""):
    meta = dict(meta, descriptionHash=hashlib.sha256(description.encode()).hexdigest())
    owners = ", ".join(meta["managedBy"]) or "atanmadı"
    size = f" · Boyut: {SIZES[meta['size']]}" if meta.get("size") in SIZES else ""
    body = (f"<!-- roku-task {json.dumps(meta, ensure_ascii=False)} -->\n"
            f"# {meta['code']} — {safe_inline(meta['title'])}\n\n"
            f"Yöneten: {owners} · Revizyon: {meta['revision']} · Durum: {safe_inline(meta['status'])}{size}\n\n"
            f"<!-- rokuos:start -->\n{description}\n<!-- rokuos:end -->{notes.rstrip()}\n\n"
            "[Görev dizini](README.md) · [Backlog](../BACKLOG.md)\n")
    write_text(path, body)


def task_notes(body):
    return body[REMOTE_BLOCK.search(body).end():].replace(
        "\n[Görev dizini](README.md) · [Backlog](../BACKLOG.md)\n", "\n")


def create_task(root, title, managed_by, code=None, description="", status="BACKLOG", priority=None, size="normal"):
    from contributions import registry, slug
    with project_lock(root):
        if config(root).get("schemaVersion") != 2:
            raise ValueError("Önce contributor migration uygulanmalı.")
        if size not in SIZES:
            raise ValueError("Boyut kucuk, normal veya buyuk olmalı.")
        code = code or "TASK-" + uuid.uuid4().hex[:12].upper()
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]{0,63}", code):
            raise ValueError("Geçersiz ortak görev kodu.")
        people = {x["id"] for x in registry(root)["contributors"]}
        owners = sorted({slug(x) for x in managed_by})
        if not set(owners) <= people:
            raise ValueError("Yöneten contributor önce kaydedilmeli.")
        path = Path(root) / "tasks" / f"{code}.md"
        if path.exists() or any(m["code"] == code for _, m, _ in task_files(root)):
            raise ValueError("Ortak görev kodu zaten var; üzerine yazılmaz.")
        values = dict(title=title, status=status, priority=priority, descriptionMarkdown=description)
        task_values(values)
        meta = dict(schemaVersion=2, id=str(uuid.uuid4()), code=code, title=title,
                    status=status, priority=priority, managedBy=owners, revision=1, size=size)
        render_task(path, meta, description, "\n\n## Çalışma ve kanıtlar\n\nHenüz kanıt eklenmedi.\n")
        _backlog(root)
        return {"code": code, "id": meta["id"], "revision": 1}


def revise_task(root, code, base_revision, patch):
    from contributions import registry, slug
    with project_lock(root):
        path, meta, body = find_task(root, code)
        if meta["revision"] != base_revision:
            raise ValueError("Ortak görev revizyonu değişmiş; yeniden oku ve uzlaştır.")
        if not set(patch) <= {"title", "status", "priority", "descriptionMarkdown", "managedBy", "size"}:
            raise ValueError("Görev kimliği değiştirilemez.")
        if "size" in patch and patch["size"] not in SIZES:
            raise ValueError("Boyut kucuk, normal veya buyuk olmalı.")
        values = dict(snapshot(meta, body), **{k: v for k, v in patch.items() if k not in ("managedBy", "size")})
        task_values(values)
        owners = sorted({slug(x) for x in patch.get("managedBy", meta["managedBy"])})
        if not set(owners) <= {x["id"] for x in registry(root)["contributors"]}:
            raise ValueError("Bilinmeyen contributor.")
        meta.update({k: v for k, v in values.items() if k != "descriptionMarkdown"})
        meta.update(managedBy=owners, revision=meta["revision"] + 1)
        if "size" in patch:
            meta["size"] = patch["size"]
        render_task(path, meta, values["descriptionMarkdown"], task_notes(body))
        _backlog(root)
        return {"code": code, "revision": meta["revision"]}


def small_limits(root):
    """Küçük işin eşikleri ve hassas yollar; proje ayarı eşiği değiştirir, hassas listeyi yalnız genişletir."""
    try:
        custom = config(root).get("smallJob") or {}
    except (OSError, ValueError):
        custom = {}
    limits = dict(SMALL)
    for key, ceiling in (("maxFiles", 10), ("maxLines", 400)):
        if type(custom.get(key)) is int and 1 <= custom[key] <= ceiling:
            limits[key] = custom[key]
    extra = [x for x in custom.get("sensitive", []) if isinstance(x, str) and x.strip()] if isinstance(custom.get("sensitive"), list) else []
    return limits, SENSITIVE + extra


def lane_scopes(root, lane):
    """Lane'in sahiplendiği yollar; sahiplik kaydı yoksa None."""
    import sqlite3
    try:
        base = _state_base(root)
        path = base / require_uuid(config(root)["localProjectId"]) / "coordination.sqlite3"
        if not path.is_file():
            return None
        db = sqlite3.connect(f"file:{path}?mode=ro", uri=True, timeout=2)
        try:
            rows = [json.loads(row[1]) for row in db.execute("SELECT workspace, scopes FROM lanes ORDER BY rowid")
                    if Path(row[0]).resolve() == lane]
        finally:
            db.close()
        return rows[-1] if rows else None
    except (OSError, ValueError, KeyError, sqlite3.Error):
        return None


def patch_id(tree, ref="HEAD"):
    """Lane'in `main`'den farkının kimliği: rebase commit kimliğini değiştirir, bu kimliği değiştirmez."""
    base = git(tree, "merge-base", "refs/heads/main", ref)
    diff = subprocess.run(["git", "-C", str(tree), "diff", "--no-renames", f"{base}..{ref}"], capture_output=True, check=True).stdout
    out = subprocess.run(["git", "-C", str(tree), "patch-id", "--stable"], input=diff, capture_output=True, check=True).stdout.decode()
    return out.split()[0][:16] if out.split() else ""


def recent_small_files(root, days=3, own=None):
    """Son günlerde küçük iş olarak kabul edilmiş commit'lerin dokunduğu dosyalar → görev kodu."""
    touched = {}
    for _, meta, body in task_files(root):
        if own and meta["code"] == own:
            continue  # görev kendi önceki ölçümünü "başka bir küçük iş" saymaz
        for sha in re.findall(r"^- Küçük iş kabulü · commit ([0-9a-f]{7,40})", body, re.M):
            try:
                age = time.time() - int(git(root, "show", "-s", "--format=%ct", sha))
                if age > days * 86400:
                    continue
                for path in git(root, "show", "--name-only", "--format=", sha).splitlines():
                    if path and not path.startswith(RECORD_PATHS):
                        touched.setdefault(path, meta["code"])
            except (ValueError, subprocess.CalledProcessError):
                continue
    return touched


def measure_job(root, lane, own=None, untracked=True):
    """Lane'deki değişikliği ölçer ve işin küçük sayılıp sayılamayacağını nedenleriyle söyler.

    Karar beyana değil ölçüme dayanır: eşik aşılır, hassas yola dokunulur ya da geçen bir test
    kaydı yoksa sonuç `normal` olur ve iş bağımsız incelemeye gider.
    """
    root, lane = Path(root).resolve(), Path(lane).resolve()
    if not (lane / ".roku/project.json").is_file() or config(lane)["localProjectId"] != config(root)["localProjectId"]:
        raise ValueError("Lane bu projenin çalışma ağacı değil.")
    base = git(lane, "merge-base", "refs/heads/main", "HEAD")
    limits, sensitive = small_limits(root)
    files, lines, binary, tests, reasons = [], 0, [], [], []
    for row in git(lane, "diff", "--numstat", "--no-renames", f"{base}..HEAD").splitlines():
        added, deleted, path = row.split("\t", 2)
        if path.startswith("orchestration/testler/") and path.endswith(".json"):
            tests.append(path)
        if path.startswith(RECORD_PATHS):
            continue
        files.append(path)
        if added == "-":
            binary.append(path)
        else:
            lines += int(added) + int(deleted)
    hits = sorted({path for path in files for pattern in sensitive if fnmatchcase(path.lower(), pattern.lower())})
    passed = failed = hollow = None
    for path in sorted(tests):
        try:
            record = read_json(lane / path)
        except (OSError, ValueError):
            continue
        counts = record.get("counts") if isinstance(record.get("counts"), dict) else {}
        if record.get("result") == "passed" and not (counts.get("total") or record.get("runner") not in (None, "other")):
            # Çıkış kodu 0 olan her komut test değildir: koşucusu tanınmayan ve tek test saymayan kayıt kanıt sayılmaz.
            hollow = record.get("id")
            continue
        if record.get("result") == "passed":
            passed, failed = record.get("id"), None
        elif record.get("result") == "failed":
            failed = record.get("id")
    docs_only = bool(files) and all(path.lower().endswith(".md") for path in files)
    scopes = lane_scopes(root, lane)
    outside = None if scopes is None else sorted(
        path for path in files if not any(path == scope or path.startswith(scope + "/") for scope in scopes))
    earlier = recent_small_files(root, own=own)
    repeats = sorted({f"{path} ({earlier[path]})" for path in files if path in earlier})
    if not files:
        reasons.append("Lane'de ürün değişikliği yok.")
    # Kapı kendi ölçümünde izlenmeyen dosyayı saymaz: test koşusunun bıraktığı önbellek işi büyütmez.
    if git(lane, "status", "--porcelain", *(() if untracked else ("--untracked-files=no",))):
        reasons.append("Kaydedilmemiş değişiklik var; ölçüm yalnız commit'lenmiş işi sayar.")
    if len(files) > limits["maxFiles"]:
        reasons.append(f"{len(files)} dosya değişti; sınır {limits['maxFiles']}.")
    if lines > limits["maxLines"]:
        reasons.append(f"{lines} satır değişti; sınır {limits['maxLines']}.")
    if binary:
        reasons.append("İkili dosya değişti: " + ", ".join(binary[:5]))
    if hits:
        reasons.append("Hassas yola dokunuldu: " + ", ".join(hits[:8]))
    if outside:
        reasons.append("Sahiplenilen kapsamın dışına çıkıldı: " + ", ".join(outside[:8]))
    if repeats:
        reasons.append("Aynı dosyaya son üç günde başka bir küçük iş dokundu; iş bölünmüş olabilir: " + ", ".join(repeats[:5]))
    if failed:
        reasons.append(f"Son test kaydı düşmüş: {failed}.")
    elif not passed and not docs_only:
        reasons.append(f"Geçen kayıt bir test koşusu değil (koşucu tanınmadı, test sayısı yok): {hollow}." if hollow
                       else "Bu lane'de geçen bir test kaydı yok.")
    return {"size": "normal" if reasons else "kucuk", "files": len(files), "lines": lines, "limits": limits,
            "sensitive": hits, "test": passed, "docsOnly": docs_only, "outOfScope": outside, "repeats": repeats, "commit": git(lane, "rev-parse", "--short", "HEAD"),
            "reasons": reasons}


def accept_small(root, lane, code):
    """Küçük işin kabulünü görev dosyasına tek satırla yazar; eşik aşıldıysa görevi normal yola yükseltir."""
    result = measure_job(root, lane, own=code)
    with project_lock(root):
        path, meta, body = find_task(root, code)
        notes = task_notes(body)
        if meta.get("size") != "kucuk":
            # Yolu görev açılırken seçilen boyut belirler: normal açılmış iş, ölçüm küçük dese de kendiliğinden kısa yola
            # inmez (onay ve inceleme ayağı sessizce düşmesin). Küçüğe almak açık bir adımdır: `revise-task`.
            return dict(result, task=code, recorded=False, note="Görev küçük açılmamış; kısa yol için önce boyutu `revise-task` ile `kucuk` yap.")
        if result["size"] == "kucuk":
            proof = f"test {result['test']}" if result["test"] else "yalnız belge"
            line = (f"- Küçük iş kabulü · commit {result['commit']} · {result['files']} dosya, {result['lines']} satır · {proof}"
                    f" · yama {patch_id(lane)}")
            if "## Kabul" not in notes:
                notes = notes.rstrip() + "\n\n## Kabul\n"
            notes = notes.rstrip() + "\n" + line + "\n"
        elif meta.get("size") != "kucuk":
            return dict(result, task=code, recorded=False)
        meta.update(size=result["size"], revision=meta["revision"] + 1)
        render_task(path, meta, snapshot(meta, body)["descriptionMarkdown"], notes)
        _backlog(root)
    return dict(result, task=code, recorded=True)


def backlog(root):
    with project_lock(root):
        _backlog(root)


def sync_mode(root, value=None):
    """RokuOS kipi: shared (ekip tek projeye yazar), per-contributor (kişisel yansı), off."""
    with project_lock(root):
        data = config(root)
        if value is None:
            return {"syncMode": data.get("syncMode")}
        if value not in ("shared", "per-contributor", "off"):
            raise ValueError("Kip shared, per-contributor veya off olmalı.")
        data["syncMode"] = value
        write_json(Path(root) / ".roku/project.json", data)
        return {"syncMode": value}


def _backlog(root):
    table = ["| Kod | Görev | Boyut | Durum | Öncelik | Yöneten |", "|---|---|---|---|---|---|"]
    index = ["# Görevler", "", "Her görev kendi Markdown dosyasındadır. Kod ve UUID repo içinde ortaktır; "
             "RokuOS kodları/UUID/sürümleri her contributor'ın Git dışında tutulan özel eşlemesindedir.", ""] + table[:]
    lines = ["# Backlog", "", "Ortak proje görevlerinin görünümü. Canlı senkron yalnız seçili contributor'ın "
             "yönettiği veya açıkça izin verdiği görevlerle yapılır.", ""] + table[:]
    for path, meta, _ in task_files(root):
        owners = ", ".join(meta.get("managedBy", [])) or "—"
        tail = (f" | {SIZES.get(meta.get('size'), 'normal')} | {safe_inline(meta['status'])} | "
                f"{meta.get('priority') if meta.get('priority') is not None else '—'} | {owners} |")
        index.append(f"| {meta['code']} | [{safe_inline(meta['title'])}]({path.name})" + tail)
        lines.append(f"| {meta['code']} | [{safe_inline(meta['title'])}](tasks/{path.name})" + tail)
    index += ["", "[Katılım](../CONTRIBUTING.md) · [Senkron](../orchestration/protocols/rokuos-sync.md) · [Backlog](../BACKLOG.md)", ""]
    lines += ["", "[Proje](README.md) · [Görevler](tasks/README.md) · [Contributor'lar](contributions/README.md)", ""]
    write_text(Path(root) / "BACKLOG.md", "\n".join(lines))
    write_text(Path(root) / "tasks/README.md", "\n".join(index))


def mirror_task(root, payload, task_code=None, connection=None):
    from contributions import mirror
    return mirror(root, payload, task_code, connection)


def graph_health(root):
    root = Path(root).resolve()
    errors, warnings, exceptions = [], [], []
    try:
        data = read_json(root / ".roku/graf-istisnalari.json")
        if data.get("schemaVersion") != 1 or not isinstance(data.get("exceptions"), list):
            raise ValueError("Şema veya istisna listesi bozuk.")
        exceptions = data["exceptions"]
        for item in exceptions:
            if (not isinstance(item, dict) or set(item) != {"pattern", "reason"} or
                    not isinstance(item["pattern"], str) or not item["pattern"].strip() or
                    not isinstance(item["reason"], str) or not item["reason"].strip()):
                raise ValueError("Her istisna yol deseni ve gerekçe taşımalı.")
    except (OSError, ValueError, TypeError, AttributeError) as exc:
        errors.append(f"Graf istisna listesi hatası: {exc}")
        exceptions = []
    graph = build_graph(root, copies=True)
    def exempt(identifier):
        return any(fnmatchcase(identifier, item["pattern"]) for item in exceptions)
    active = [n for n in graph["nodes"] if not exempt(n["id"])]
    for node in active:
        if node["type"] != "md":
            continue
        if not node["reachable"]:
            errors.append("Kökten ulaşılamayan Markdown: " + node["id"])
        if node["orphan"]:
            errors.append("Yetim dosya: " + node["id"])
        for flag in ("unreadable", "large", "special"):
            if node.get(flag):
                errors.append(f"Markdown okunamadı ({flag}): " + node["id"])
        if node["deadEnd"]:
            warnings.append("Çıkmaz Markdown: " + node["id"])
    for edge in graph["edges"]:
        if edge["broken"]:
            errors.append(f"Kırık link: {edge['source']} → {edge['target']}")
    for issue in graph.get("issues", []):
        errors.append(issue["reason"] + ": " + issue["source"])
    patterns = project_ignores(root)
    for folder, dirs, names in os.walk(root):
        base = Path(folder).relative_to(root).parts
        dirs[:] = [d for d in dirs if not is_ignored(base + (d,), patterns)]
        rel = (Path(folder) / "README.md").relative_to(root).as_posix()
        if names == ["README.md"] and not dirs and not exempt(rel):
            warnings.append("Yalnız README dizini: " + str(Path(folder).relative_to(root)))
    stats = dict(graph["stats"])
    stats.update(checkedMarkdown=sum(n["type"] == "md" for n in active),
                 unreachableMarkdown=sum(n["type"] == "md" and not n["reachable"] for n in active),
                 orphanMarkdown=sum(n["type"] == "md" and n["orphan"] for n in active),
                 exemptMarkdown=sum(n["type"] == "md" and exempt(n["id"]) for n in graph["nodes"]))
    return {"errors": errors, "warnings": warnings, "stats": stats, "exceptions": exceptions}


DISCOVERY_ROOTS = (".agents/skills", ".claude/skills")


def skill_copies(root):
    """Sağlayıcı keşif girişleri skills/ içeriğinden türetilir; elle yazılmaz."""
    root = Path(root)
    present = sorted(p.name for p in (root / "skills").iterdir() if (p / "SKILL.md").is_file())
    packages = [n for n in present if n != "roku-project"]
    files = {}
    for base in DISCOVERY_ROOTS:
        index = "# Proje becerileri\n\n" + "".join(f"- [{n}]({n}/README.md)\n" for n in packages) + "\n[Üst dizin](../README.md)\n"
        for name in packages:
            files[f"{base}/{name}/SKILL.md"] = (
                f'---\nname: {name}\ndescription: "Proje-yerel {name} akışı; ortak Roku Project rol–model politikasını uygular."\n---\n\n'
                f"Önce [asıl skill](../../../skills/{name}/SKILL.md) dosyasını oku. Çalışma kaynakları `skills/{name}/` altındadır. "
                "Proje AGENTS.md ve model politikası önceliklidir.\n")
            files[f"{base}/{name}/README.md"] = (
                f"# {name} keşif girişi\n\n[Giriş](SKILL.md) · [Asıl paket](../../../skills/{name}/README.md) · [Üst dizin](../README.md)\n")
        if "roku-project" in present:
            files[f"{base}/roku-project/SKILL.md"] = (
                '---\nname: roku-project\ndescription: "Roku Project proje beyni ve çok agent çalışma düzeni; '
                'yeni proje başlatma ve mevcut proje yönetimi."\n---\n\n'
                "Önce [asıl skill](../../../skills/roku-project/SKILL.md) dosyasını oku ve uygula.\n")
            files[f"{base}/roku-project/README.md"] = (
                "# Roku Project keşif girişi\n\n[Giriş](SKILL.md) · [Asıl paket](../../../skills/roku-project/README.md) · [Üst dizin](../README.md)\n")
            index += "\n[Roku Project](roku-project/README.md)\n"
        files[f"{base}/README.md"] = index
    return files


def skill_copy_errors(root):
    root = Path(root)
    expected = skill_copies(root)
    errors = [f"Skill keşif girişi güncel değil: {rel} (sync-skills çalıştır)" for rel, content in expected.items()
              if not (root / rel).is_file() or (root / rel).read_text(encoding="utf-8") != content]
    for base in DISCOVERY_ROOTS:
        for path in (root / base).rglob("*") if (root / base).is_dir() else []:
            if path.is_file() and path.relative_to(root).as_posix() not in expected:
                errors.append(f"Karşılığı olmayan skill keşif girişi: {path.relative_to(root).as_posix()} (sync-skills çalıştır)")
    return errors


def sync_skills(root):
    """Keşif girişlerini skills/ ile eşitle; yalnız bu iki dizinin içine yazar."""
    root = Path(root).resolve()
    expected = skill_copies(root)
    for base in DISCOVERY_ROOTS:
        folder = root / base
        if folder.is_symlink():
            raise ValueError(f"Keşif dizini symlink olamaz: {base}")
        for path in sorted(folder.rglob("*"), reverse=True) if folder.is_dir() else []:
            if path.is_file() and path.relative_to(root).as_posix() not in expected:
                path.unlink()
            elif path.is_dir() and not any(path.iterdir()):
                path.rmdir()
    for rel, content in expected.items():
        write_text(root / rel, content)
    return {"written": len(expected)}


def core_drift(root):
    """Çekirdek listesine göre projede değiştirilmiş veya silinmiş çekirdek dosyalar."""
    root = Path(root)
    try:
        files = read_json(root / ".roku/cekirdek.json")["files"]
    except (OSError, ValueError, KeyError, TypeError):
        return None
    drift = []
    for relative, expected in sorted(files.items()):
        path = root / relative
        if not path.is_file():
            drift.append("Çekirdek dosya silinmiş: " + relative)
        elif hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            drift.append("Çekirdek dosya değiştirilmiş: " + relative)
    return drift


def shadowed_test_packages(root):
    """`tests/` altında adı Python'un kendi modülüyle aynı olan klasörler.

    `unittest discover -s tests` böyle bir klasörü paket olarak içe aktaramaz (ör. `tests/site`, `tests/test`,
    `tests/json`): Python aynı adlı kendi modülünü bulur ve testler sessizce koşmaz ya da hata verir.
    """
    folder = Path(root) / "tests"
    names = getattr(sys, "stdlib_module_names", frozenset())
    try:
        clash = sorted(p.name for p in folder.iterdir() if p.is_dir() and p.name in names)
    except OSError:
        return []
    return [f"Test klasörü adı Python'un kendi modülüyle çakışıyor: tests/{name} (başka ad ver, ör. tests/{name}_testleri)" for name in clash]


def validate(root):
    root = Path(root).resolve()
    errors = []
    patterns = project_ignores(root)
    files = []
    for folder, dirs, names in os.walk(root):
        base = Path(folder).relative_to(root).parts
        dirs[:] = [x for x in dirs if not is_ignored(base + (x,), patterns)]
        if "README.md" not in names:
            errors.append(f"README.md eksik: {Path(folder).relative_to(root)}")
        files.extend(Path(folder) / name for name in names)
    health = graph_health(root)
    errors.extend(health["errors"])
    errors.extend(skill_copy_errors(root))
    errors.extend(shadowed_test_packages(root))
    try:
        data = config(root)
        require_uuid(data["localProjectId"])
        if (data.get("schemaVersion") != 2 or data.get("syncMode") not in ("shared", "per-contributor", "off") or
                set(data) - {"schemaVersion", "name", "kind", "localProjectId", "mode", "templateRevision", "syncMode", "validateIgnore", "worktreeIdleDays", "smallJob", "modules", "preview", "gate", "productPaths", "mergeApproval", "maxActiveLanes"}):
            errors.append("Proje v2 olmalı; özel RokuOS bağları Git içinde tutulamaz.")
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import kapi
        errors.extend(kapi.gate_map_errors(data.get("gate")))
        lanes = data.get("maxActiveLanes", 2)
        if type(lanes) is not int or not 1 <= lanes <= 4:
            errors.append("maxActiveLanes 1 ile 4 arasında bir tamsayı olmalı (aynı anda açık lane ve çalışan worker sınırı; varsayılan 2).")
        extra = data.get("validateIgnore", [])
        if (not isinstance(extra, list) or
                any(not isinstance(x, str) or not x.strip("/") or x.startswith("/") or ".." in x.split("/") for x in extra)):
            errors.append("validateIgnore proje içi göreli dizin desenlerinin listesi olmalı.")
        from contributions import registry, slug
        people = registry(root)["contributors"]
        owners = [slug(x["id"]) for x in people]
        if len(set(owners)) != len(owners):
            errors.append("Yinelenen contributor kimliği.")
        seen, codes = set(), set()
        for path in (root / "tasks").glob("*.md"):
            if path.name != "README.md" and not TASK_MARKER.match(path.read_text(encoding="utf-8")):
                errors.append(f"Görev metadata'sı eksik veya bozuk: {path.name}")
        for path, meta, body in task_files(root):
            require_uuid(meta["id"])
            if (meta.get("schemaVersion") != 2 or set(meta) - {"size"} != {"schemaVersion", "id", "code", "title", "status", "priority", "managedBy", "revision", "descriptionHash"}
                    or meta.get("size", "normal") not in SIZES):
                errors.append(f"Ortak görevde özel canlı metadata var: {path.name}")
            if meta["id"] in seen or meta["code"] in codes:
                errors.append(f"Yinelenen görev: {meta['code']}")
            seen.add(meta["id"])
            codes.add(meta["code"])
            if path.name != meta["code"] + ".md" or type(meta["revision"]) is not int or meta["revision"] < 1:
                errors.append(f"Geçersiz görev kod/revizyon: {path.name}")
            if not isinstance(meta["managedBy"], list) or not set(meta["managedBy"]) <= set(owners):
                errors.append(f"Bilinmeyen yöneten contributor: {path.name}")
            find_task(root, meta["code"])
            task_values(snapshot(meta, body))
        if (root / ".git").exists() and git(root, "ls-files", "--", ".roku-local"):
            errors.append("Özel .roku-local dosyaları Git tarafından izleniyor.")
    except (OSError, ValueError, KeyError, TypeError, subprocess.CalledProcessError) as exc:
        errors.append(f"Proje/görev metadata hatası: {exc}")
    return errors



RECORD_TYPES = {
    "brief": ("orchestration/briefs", "LANE.md"),
    "run": ("orchestration/runs", "RUN.md"),
    "integration": ("orchestration/integration", "INTEGRATION.md"),
    "decision": ("decisions", "DECISION.md"),
    "followup": ("followups", "FOLLOWUP.md"),
    "archive": ("archive", "ARCHIVE.md"),
}


def new_record(root, kind, identifier, task=None, short=False):
    """Render links relative to the destination; never overwrite a record."""
    root = Path(root).resolve()
    if kind not in RECORD_TYPES or not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]{0,95}", identifier):
        raise ValueError("Geçersiz kayıt türü veya kimliği.")
    if kind == "decision" and not re.fullmatch(r"S-[0-9]{2,}-[a-z0-9-]+", identifier):
        raise ValueError("Karar kimliği S-<iki basamak>-<kısa-ad> olmalı.")
    if task and (not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]{0,63}", task) or
                 not (root / "tasks" / (task + ".md")).is_file()):
        raise ValueError("İlgili görev bulunamadı.")
    folder, template = RECORD_TYPES[kind]
    if short:
        if kind != "brief":
            raise ValueError("Kısa biçim yalnız brief içindir.")
        template = "LANE-KUCUK.md"
    source = root / "templates" / template
    target = root / folder / (identifier + ".md")
    index = target.parent / "README.md"
    # The canonical folder/template cannot be redirected through a symlink.
    for path in (target, index, source):
        if path.is_symlink() or path.resolve() != path or not path.resolve().is_relative_to(root):
            raise ValueError("Kayıt, indeks veya şablon yolu yönlendirilemez.")
    content = source.read_text(encoding="utf-8")
    def link(match):
        parsed = urlsplit(match[1])
        if parsed.scheme or parsed.netloc or not parsed.path:
            return match[0]
        destination = (source.parent / unquote(parsed.path)).resolve()
        if not destination.is_relative_to(root):
            raise ValueError("Şablon bağlantısı proje dışına çıkıyor.")
        relative = os.path.relpath(destination, target.parent).replace(os.sep, "/")
        return "](" + relative + ("#" + parsed.fragment if parsed.fragment else "") + ")"
    content = re.sub(r"\]\(([^)\s]+)\)", link, content)
    content = content.replace("{{ID}}", identifier).replace("{{TASK}}", task or "atanmadı")
    content = f"<!-- roku-record type={kind} id={identifier} -->\n" + content
    if task:
        content += f"\n[İlgili görev]({os.path.relpath(root / 'tasks' / (task + '.md'), target.parent)})\n"
    with project_lock(root):
        if target.exists():
            raise ValueError("Kayıt zaten var; üzerine yazılmaz.")
        listing = index.read_text(encoding="utf-8")
        if "## Yeni kayıtlar" not in listing:
            listing = listing.rstrip() + "\n\n## Yeni kayıtlar\n\n| Kimlik | Tür | Görev |\n|---|---|---|\n"
        listing = listing.rstrip() + f"\n| [{identifier}]({target.name}) | {kind} | {task or '—'} |\n"
        # Exclusive create also guards against a writer that does not use our lock.
        with target.open("x", encoding="utf-8") as stream:
            stream.write(content)
        try:
            write_text(index, listing)
        except OSError:
            target.unlink()  # only the exact new file created above
            raise
    return {"path": str(target.relative_to(root)), "index": str(index.relative_to(root))}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    commands = parser.add_subparsers(dest="command", required=True)
    binding = commands.add_parser("bind")
    binding.add_argument("--connection", type=Path, required=True)
    binding.add_argument("--project-input", type=Path, required=True)
    binding.add_argument("--workspace-id", required=True)
    binding.add_argument("--project-id", required=True)
    binding.add_argument("--category-id", action="append", required=True)
    mirror = commands.add_parser("mirror-task")
    mirror.add_argument("--input", type=Path, required=True)
    mirror.add_argument("--task", required=True)
    mirror.add_argument("--connection", type=Path, required=True)
    create = commands.add_parser("create-task")
    create.add_argument("--title", required=True)
    create.add_argument("--managed-by", action="append", default=[])
    create.add_argument("--code")
    create.add_argument("--description-file", type=Path)
    create.add_argument("--status", default="BACKLOG")
    create.add_argument("--priority", type=int)
    create.add_argument("--size", choices=sorted(SIZES), default="normal", help="İşin yolu: kucuk, normal veya buyuk.")
    measure = commands.add_parser("boyut", help="Lane'deki işi ölç: küçük sayılır mı, sayılmazsa neden.")
    measure.add_argument("--lane", type=Path, required=True)
    measure.add_argument("--task", help="Verilirse sonuç görev dosyasına yazılır; eşik aşıldıysa görev normal yola yükselir.")
    revise = commands.add_parser("revise-task")
    revise.add_argument("--task", required=True)
    revise.add_argument("--base-revision", type=int, required=True)
    revise.add_argument("--patch", type=Path, required=True)
    record = commands.add_parser("new-record")
    record.add_argument("--type", choices=sorted(RECORD_TYPES), required=True)
    record.add_argument("--id", required=True)
    record.add_argument("--task")
    record.add_argument("--kisa", action="store_true", help="Küçük iş için kısa brief şablonu.")
    commands.add_parser("backlog")
    kip = commands.add_parser("sync-mode")
    kip.add_argument("value", nargs="?", choices=("shared", "per-contributor", "off"))
    commands.add_parser("sync-skills")
    validation = commands.add_parser("validate")
    validation.add_argument("--rapor", action="store_true")
    args = parser.parse_args(argv)
    try:
        if args.command == "bind":
            result = bind(args.root, args.workspace_id, args.project_id, args.category_id, read_json(args.connection), read_json(args.project_input))
        elif args.command == "mirror-task":
            result = mirror_task(args.root, read_json(args.input), args.task, read_json(args.connection))
        elif args.command == "create-task":
            description = args.description_file.read_text(encoding="utf-8") if args.description_file else ""
            result = create_task(args.root, args.title, args.managed_by, args.code, description, args.status, args.priority, args.size)
        elif args.command == "boyut":
            result = accept_small(args.root, args.lane, args.task) if args.task else measure_job(args.root, args.lane)
            print(json.dumps(result, ensure_ascii=False, indent=2))
            return 0 if result["size"] == "kucuk" else 3
        elif args.command == "revise-task":
            result = revise_task(args.root, args.task, args.base_revision, read_json(args.patch))
        elif args.command == "new-record":
            result = new_record(args.root, args.type, args.id, args.task, args.kisa)
        elif args.command == "sync-mode":
            result = sync_mode(args.root, args.value)
        elif args.command == "sync-skills":
            result = sync_skills(args.root)
        elif args.command == "backlog":
            backlog(args.root)
            result = {"backlog": "updated"}
        else:
            errors = validate(args.root)
            result = {"ok": not errors, "errors": errors}
            if args.rapor:
                health = graph_health(args.root)
                result.update(graph=health["stats"], warnings=health["warnings"], exceptions=health["exceptions"])
                drift = core_drift(args.root)
                result["coreDrift"] = "çekirdek listesi yok" if drift is None else drift
            print(json.dumps(result, ensure_ascii=False, indent=2))
            return int(bool(errors))
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    except (ValueError, OSError, KeyError, TypeError, subprocess.CalledProcessError) as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
