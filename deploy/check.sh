#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash -n deploy/check.sh
if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  # Daemon gerekmez. Gerçek .env dosyalarını okumaz ve çözülmüş sırları basmaz.
  POSTGRES_PASSWORD=synthetic-config-check docker compose --env-file /dev/null \
    -f deploy/docker-compose.yml config --no-env-resolution --quiet
  echo 'PASS: Compose şeması ve değişken çözümlemesi (sentetik parola); imaj/runtime/deploy doğrulanmadı.'
else
  # YAML bir JSON üst kümesidir; gerçek bir YAML parser gerekir, regex doğrulaması yapılmaz.
  python3 - <<'PY'
from pathlib import Path
try:
    import yaml
except ImportError:
    raise SystemExit('YAML doğrulanamadı: Docker Compose veya PyYAML kurulu olmalı.')
data = yaml.safe_load(Path('deploy/docker-compose.yml').read_text())
assert set(data['services']) == {'db', 'api', 'web'}
print('PASS: yalnız YAML parse; Compose şeması/imaj/runtime/deploy doğrulanmadı.')
PY
fi
