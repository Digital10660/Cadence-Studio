#!/usr/bin/env bash
# Kadro — installation sur un VPS Ubuntu (22.04 / 24.04), à lancer en root :
#   bash install.sh                         -> accès par l'adresse IP (http)
#   bash install.sh mondomaine.com moi@mail  -> nom de domaine + HTTPS automatique
set -euo pipefail

DOMAIN="${1:-}"
EMAIL="${2:-}"
REPO="https://github.com/Digital10660/Cadence-Studio.git"
DIR="/opt/kadro"
PORT=8790

echo "==> Mise à jour du système et installation des outils"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y git python3 python3-venv python3-pip ffmpeg nginx ufw
if [ -n "$DOMAIN" ]; then apt-get install -y certbot python3-certbot-nginx; fi

echo "==> Utilisateur système 'kadro'"
id kadro >/dev/null 2>&1 || useradd --system --create-home --home-dir /home/kadro --shell /usr/sbin/nologin kadro

echo "==> Récupération du code"
if [ -d "$DIR/.git" ]; then git -C "$DIR" pull --ff-only; else git clone --depth 1 "$REPO" "$DIR"; fi
mkdir -p "$DIR/data" "$DIR/library" "$DIR/exports"

echo "==> Environnement Python"
python3 -m venv "$DIR/.venv"
"$DIR/.venv/bin/pip" install --upgrade pip
"$DIR/.venv/bin/pip" install -r "$DIR/requirements.txt"
chown -R kadro:kadro "$DIR"

echo "==> Service Kadro (démarrage automatique)"
cat > /etc/systemd/system/kadro.service <<EOF
[Unit]
Description=Kadro
After=network-online.target

[Service]
User=kadro
WorkingDirectory=$DIR
Environment=CADENCE_PUBLIC=1
Environment=CADENCE_HOST=127.0.0.1
Environment=CADENCE_PORT=$PORT
Environment=HF_HOME=/home/kadro/.cache/huggingface
ExecStart=$DIR/.venv/bin/python -u server.py --no-browser
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now kadro

echo "==> Nginx (porte d'entrée web)"
SERVER_NAME="${DOMAIN:-_}"
cat > /etc/nginx/sites-available/kadro <<EOF
server {
    listen 80;
    server_name $SERVER_NAME;
    client_max_body_size 2g;              # vidéos jusqu'à 2 Go
    proxy_request_buffering off;          # envoi direct des gros fichiers
    proxy_read_timeout 900s;
    proxy_send_timeout 900s;
    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF
ln -sf /etc/nginx/sites-available/kadro /etc/nginx/sites-enabled/kadro
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

echo "==> Pare-feu"
ufw allow OpenSSH >/dev/null
ufw allow 'Nginx Full' >/dev/null
ufw --force enable >/dev/null

if [ -n "$DOMAIN" ]; then
  echo "==> Certificat HTTPS (Let's Encrypt)"
  if [ -n "$EMAIL" ]; then certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$EMAIL" --redirect
  else certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect; fi
fi

IP=$(curl -s -4 ifconfig.me || hostname -I | awk '{print $1}')
echo
echo "============================================================"
echo " Kadro est installé."
if [ -n "$DOMAIN" ]; then echo " Site    : https://$DOMAIN"; echo " Studio  : https://$DOMAIN/studio"; echo " Admin   : https://$DOMAIN/admin"
else echo " Site    : http://$IP"; echo " Studio  : http://$IP/studio"; echo " Admin   : http://$IP/admin"
     echo " (sans domaine : pas de HTTPS, à utiliser seulement pour tester)"; fi
echo " Crée ton compte en premier : le premier compte est l'administrateur."
echo " Le modèle de transcription se télécharge au premier démarrage (quelques minutes)."
echo "============================================================"
