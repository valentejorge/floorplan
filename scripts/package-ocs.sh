#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="${ROOT_DIR}/dist/floorplan"
OUT_DIR="${ROOT_DIR}/release"

VERSION="$(php -r '$j = json_decode(file_get_contents($argv[1]), true); echo $j["version"] ?? "0.0.0";' "${DIST_DIR}/infos.json")"
ARCHIVE_NAME="floorplan-v${VERSION}.zip"
ARCHIVE_PATH="${OUT_DIR}/${ARCHIVE_NAME}"

# Verify required OCS extension files exist
REQUIRED_FILES=(
  "infos.json"
  "hook.xml"
  "install.php"
  "uninstall.php"
  "setup.php"
  "require/db.php"
  "require/AuthGuard.php"
  "require/bootstrap_ajax.php"
  "require/MapEngine.php"
  "cd_floorplan/cd_floorplan.php"
  "ms_floorplan/ms_floorplan.php"
  "ms_floorplan/assets/map-bundle.js"
  "ms_floorplan/assets/style.css"
)

for rel in "${REQUIRED_FILES[@]}"; do
  if [[ ! -f "${DIST_DIR}/${rel}" ]]; then
    echo "ERROR: Missing required extension file: dist/floorplan/${rel}" >&2
    exit 1
  fi
done

mkdir -p "${OUT_DIR}"
rm -f "${ARCHIVE_PATH}"

# Package using Python's built-in zipfile so no external `zip` binary is required
python3 - "${DIST_DIR}" "${ARCHIVE_PATH}" <<'PY'
import os
import sys
import zipfile

src_dir, archive_path = sys.argv[1], sys.argv[2]
excluded = {'dense_room_7.json', '.DS_Store'}

with zipfile.ZipFile(archive_path, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
    for root, _dirs, files in os.walk(src_dir):
        for name in sorted(files):
            if name in excluded:
                continue
            full_path = os.path.join(root, name)
            arcname = os.path.join('floorplan', os.path.relpath(full_path, src_dir))
            zf.write(full_path, arcname)

print(f"Packaged {archive_path} ({os.path.getsize(archive_path)} bytes)")
PY
