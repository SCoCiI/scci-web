#!/bin/bash
# EC2 first-boot setup for Amazon Linux 2023 on arm64 (SPEC-0002 §6).
# Paste into "User data" when launching the instance. Safe to re-run.
set -euxo pipefail

COMPOSE_VERSION=v5.8.1

# Receive the latest Amazon Linux updates instead of staying on the AMI's release.
echo latest > /etc/dnf/vars/releasever
dnf -y upgrade
dnf -y install docker dnf-automatic

# Rotate container logs so they cannot fill the disk.
mkdir -p /etc/docker
cat > /etc/docker/daemon.json <<'JSON'
{ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "3" } }
JSON
systemctl enable --now docker

# Docker Compose plugin (not packaged for Amazon Linux 2023), checksum verified.
plugins=/usr/local/lib/docker/cli-plugins
mkdir -p "$plugins"
cd "$plugins"
base="https://github.com/docker/compose/releases/download/${COMPOSE_VERSION}/docker-compose-linux-aarch64"
curl -fsSL "$base" -o docker-compose-linux-aarch64
curl -fsSL "$base.sha256" -o docker-compose-linux-aarch64.sha256
sha256sum -c docker-compose-linux-aarch64.sha256
mv docker-compose-linux-aarch64 docker-compose
rm docker-compose-linux-aarch64.sha256
chmod 755 docker-compose
cd /

# Apply security updates automatically (ADR-0005 §6).
sed -i 's/^upgrade_type.*/upgrade_type = security/; s/^apply_updates.*/apply_updates = yes/' /etc/dnf/automatic.conf
systemctl enable --now dnf-automatic.timer

# 2 GB swap as a safety margin for memory spikes.
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
swapon -a

# One directory per project on this host.
mkdir -p /opt/scci
chmod 700 /opt/scci
