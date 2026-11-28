#!/usr/bin/env bash
# Kadro — mettre à jour le serveur avec la dernière version GitHub (en root) : bash /opt/kadro/deploy/update.sh
set -euo pipefail
git -C /opt/kadro pull --ff-only
/opt/kadro/.venv/bin/pip install -q -r /opt/kadro/requirements.txt
chown -R kadro:kadro /opt/kadro
systemctl restart kadro
echo "Kadro est à jour."
