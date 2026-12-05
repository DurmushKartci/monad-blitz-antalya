#!/usr/bin/env python3
"""Bounded Sonnet-authored image request → Codex CLI adapter (plan by default)."""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'core'))
from roku_project import ROOT, config, read_json, require_uuid, task_files, write_json


def contained(root, value):
    path = (root / value).resolve()
    if not path.is_relative_to(root):
        raise ValueError("Asset yolu proje dışına çıkamaz.")
    return path


def plan(root, request):
    root = Path(root).resolve()
    if request.get("requestedByModel") != "claude-sonnet-5-5":
        raise ValueError("Görsel promptunun sahibi Sonnet 5.5 olmalı.")
    if not request.get("parentRunId") or not request.get("prompt", "").strip():
        raise ValueError("Sonnet üst run ve gerçek prompt gerekli.")
    if not any(meta["code"] == request.get("taskCode") for _, meta, _ in task_files(root)):
        raise ValueError("İstek gerçek proje görevüne bağlı olmalı.")
    output = contained(root, request["output"])
    if output.suffix.lower() != ".png" or output.exists():
        raise ValueError("Çıktı yeni bir PNG yolu olmalı; mevcut dosya ezilmez.")
    references = [contained(root, x) for x in request.get("references", [])]
    if any(not p.is_file() for p in references):
        raise ValueError("Referans dosyası bulunamadı.")
    policy = read_json(root / "orchestration/policies/models.json")
    role = policy["roles"]["image-generator"]
    model = role["coordinatorModel"]
    effort = role.get("effort")
    if not isinstance(effort, str) or not effort.strip():
        raise ValueError("models.json roles.image-generator.effort gerekli; varsayılan yok.")
    argv = ["codex", "exec", "--json", "--ephemeral", "--sandbox", "workspace-write",
            "--model", model, "-c", f"model_reasoning_effort={effort}", "-C", str(root)]
    for ref in references:
        argv.extend(["--image", str(ref)])
    argv.extend(["--", "-"])
    prompt = ("Bu Sonnet 5.5 asset-director tarafından verilen sınırlı görüntü alt işidir.\n"
              "Yerleşik image_gen/image generation aracını kullan. Araç yoksa BLOCKED bildir.\n"
              "Python/PIL/SVG/canvas veya başka API ile çizim ikamesi yapma.\n"
              "Yeni worker/fleet başlatma, Git veya RokuOS kaydı değiştirme.\n"
              "Alt ajan/ikinci model başlatma yasak.\n"
              "Argüman/ortam gösteren süreç listesi yasak "
              "(ps aux, ps -ef, pgrep -a/-l, /proc/*/environ).\n"
              "Sır dosyaları (.env*, anahtarlar, .roku-local) okunmaz.\n"
              "Push yok; reset --hard yok.\n"
              "Üretilen gerçek görüntüyü aşağıdaki yeni PNG yoluna kaydet; diğer dosyaları değiştirme.\n"
              f"Çıktı: {output}\n\nSONNET PROMPTU:\n{request['prompt']}\n")
    return {"argv": argv, "stdin": prompt, "output": str(output),
            "requestedModel": model, "actualModel": "UNKNOWN", "imageModel": "UNKNOWN",
            "taskCode": request["taskCode"], "parentRunId": request["parentRunId"]}


def execute(root, request, timeout=300):
    root = Path(root).resolve()
    output = contained(root, request["output"])
    runtime = Path(os.environ.get("ROKU_PROJECT_STATE_DIR", str(Path.home() / ".local/state/roku-project")))
    identity = require_uuid(config(root)["localProjectId"])
    lock_dir = runtime / identity / "asset-locks"
    lock_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    key = hashlib.sha256(str(output).encode()).hexdigest()
    with (lock_dir / (key + ".lock")).open("a") as handle:
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as exc:
            raise ValueError("Bu asset çıktısı başka bir worker tarafından sahiplenilmiş.") from exc
        try:
            return _execute(root, request, timeout)
        finally:
            fcntl.flock(handle, fcntl.LOCK_UN)


def _execute(root, request, timeout):
    result = plan(root, request)
    runtime = Path(os.environ.get("ROKU_PROJECT_STATE_DIR", str(Path.home() / ".local/state/roku-project")))
    run_id = str(uuid.uuid4())
    folder = runtime / config(root)["localProjectId"] / "asset-runs" / run_id
    folder.mkdir(parents=True, mode=0o700)
    Path(result["output"]).parent.mkdir(parents=True, exist_ok=True)
    write_json(folder / "request.json", request)
    with (folder / "stdout.jsonl").open("w") as stdout, (folder / "stderr.log").open("w") as stderr:
        process = subprocess.Popen(result["argv"], stdin=subprocess.PIPE, stdout=stdout,
                                   stderr=stderr, text=True, start_new_session=True)
        try:
            process.communicate(result["stdin"], timeout=timeout)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGTERM)
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                os.killpg(process.pid, signal.SIGKILL)
                process.wait()
            result["timedOut"] = True
    output = Path(result["output"])
    png = output.is_file() and output.read_bytes()[:8] == b"\x89PNG\r\n\x1a\n"
    # A file or a claimed tool name alone is not proof that imagegen ran.
    result.update({"runId": run_id, "exitCode": process.returncode,
                   "result": "NEEDS_TOOL_AND_VISUAL_REVIEW" if png and process.returncode == 0 else "BLOCKED",
                   "outputSha256": hashlib.sha256(output.read_bytes()).hexdigest() if png else None,
                   "toolEvidenceVerified": False, "evidenceDirectory": str(folder)})
    write_json(folder / "result.json", result)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--request", type=Path, required=True)
    parser.add_argument("--execute", action="store_true")
    parser.add_argument("--timeout", type=int, default=300)
    args = parser.parse_args()
    try:
        request = read_json(args.request)
        result = execute(args.root, request, args.timeout) if args.execute else plan(args.root, request)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 1 if result.get("result") == "BLOCKED" else 0
    except (OSError, ValueError, KeyError) as exc:
        print(json.dumps({"result": "BLOCKED", "error": str(exc)}, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
