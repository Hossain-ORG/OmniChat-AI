#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 22.04/24.04 server. Run: sudo bash deploy/setup-server.sh
# Installs: swap, Node.js 24, PM2 (+ log rotation), Caddy (HTTPS), firewall.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then echo "Run with sudo"; exit 1; fi
APP_USER="${SUDO_USER:-root}"

echo "==> System packages"
apt-get update -y
DEBIAN_FRONTEND=noninteractive apt-get upgrade -y
apt-get install -y curl git ufw ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https

echo "==> Swap (2 GB) so 'next build' does not run out of memory on small servers"
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> Node.js 24"
if ! command -v node >/dev/null || [ "$(node -v | cut -d. -f1)" != "v24" ]; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y nodejs
fi

echo "==> PM2"
npm install -g pm2
sudo -u "$APP_USER" -H pm2 install pm2-logrotate || true
env PATH="$PATH:/usr/bin" pm2 startup systemd -u "$APP_USER" --hp "$(getent passwd "$APP_USER" | cut -d: -f6)"

echo "==> Caddy"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

echo "==> Firewall: SSH, HTTP, HTTPS only (the app's port 3000 stays private)"
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo "==> Done. Next: clone the repo, add .env, run deploy/deploy.sh, set up the Caddyfile."
