# Production Deployment Guide

## Environment Hardening
- Set `NODE_ENV=production`
- Generate strong 64-byte random strings for `JWT_SECRET` and `SESSION_SECRET`
- Change `ADMIN_PASSWORD` and `POSTGRES_PASSWORD`
- Set `COOKIE_SECURE=true` behind HTTPS
- Restrict `CORS_ORIGIN` to your exact HTTPS domain

## TLS / Reverse Proxy
Place Caddy, Nginx, or Cloudflare in front of the Docker Compose stack to terminate HTTPS and secure WebSockets (`wss://`). Ensure proxy headers include:
- `Upgrade $http_upgrade`
- `Connection "Upgrade"`
- `X-Forwarded-Proto https`

## Horizontal Scaling (Multiple Node.js Instances)
- All instances connect to the same PostgreSQL database and Redis instance.
- Socket.IO automatically attaches `@socket.io/redis-adapter` when Redis is connected so broadcasts reach participants connected to any Node.js worker.
- Ensure load balancer uses sticky sessions (or WebSocket-only transport) for optimal Socket.IO reliability.
