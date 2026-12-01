#!/bin/bash
# Mika 一键部署脚本（在 Lighthouse 服务器上执行）
set -e

echo "==> 安装 Docker（如未安装）"
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
  systemctl enable docker && systemctl start docker
fi

echo "==> 安装 docker compose 插件（如未安装）"
if ! docker compose version >/dev/null 2>&1; then
  apt-get update -y && apt-get install -y docker-compose-plugin || yum install -y docker-compose-plugin
fi

echo "==> 构建并启动服务"
mkdir -p /opt/mika
cd /opt/mika
docker compose up -d --build

echo "==> 完成。访问 http://<服务器公网IP>:3000/mika"
docker compose ps
