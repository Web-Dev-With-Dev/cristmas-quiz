# GDGoC LDCE — Christmas × Hogwarts: The Magical Quiz Championship

A production-ready, real-time multiplayer quiz web application built for **Google Developer Groups on Campus — L.D. College of Engineering (LDCE)**.

- **Event Date:** 25 December 2026
- **Time:** 8:00 PM IST
- **Mode:** Online (Google Meet + Simultaneous Mobile/Laptop Play)
- **Motto:** *Build • Learn • Create*

---

## Quick Start (Docker Compose)

```bash
cp .env.example .env
docker compose up --build
```

Services started:
- **Frontend (Nginx):** `http://localhost`
- **Backend API & Socket.IO:** `http://localhost:4000`
- **PostgreSQL 16:** `localhost:5432`
- **Redis 7:** `localhost:6379`

Default seeded room & host credentials:
- **Room Code:** `GDG26X` (30 pre-seeded questions across 3 rounds)
- **Host Login:** `host@gdgocldce.org` / `Hogwarts@2026!` (override in `.env`)

---

## Local Development (Without Docker for App)

1. Start PostgreSQL and Redis (locally or via `docker compose up postgres redis -d`).
2. Copy `.env.example` to `.env` in both root and `backend/`.
3. **Backend:**
   ```bash
   cd backend
   npm install
   npx prisma generate
   npx prisma db push
   npm run prisma:seed
   npm run dev
   ```
4. **Frontend:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`.

---

## Application Routes

| Route | Purpose |
| --- | --- |
| `/` | Cinematic vintage Christmas × Hogwarts landing page |
| `/join` | Participant join page (room code / QR link, Sorting Hat house reveal) |
| `/room/:code` | Participant waiting lobby & house balance |
| `/play/:code` | Live quiz arena (mobile-first, server-synced timer) |
| `/leaderboard/:code` | Live individual & house standings |
| `/results/:code` | Final House Cup / Champion celebration screen |
| `/host/login` | Secure host/admin sign-in |
| `/host/dashboard` | Event management, question bank CRUD, JSON/CSV import, QR code |
| `/host/:code` | Live host control room & answer distribution |
| `/display/:code` | Read-only Google Meet projector screen |

---

## Testing & Concurrency Load Testing

Run automated unit tests (scoring engine, tie-breakers, CSV, room code utils):
```bash
cd backend
npm test
```

Run the Socket.IO concurrency load test against a running local server:
```bash
cd backend
npx tsx scripts/load-test.ts --url http://localhost:4000 --room GDG26X --users 100
```

Test progressively with `10`, `50`, `100`, `250`, and `500` concurrent users.

---

## Documentation

- [REST API Reference](docs/API.md)
- [WebSocket Events Documentation](docs/WEBSOCKETS.md)
- [Host & Admin Usage Guide](docs/ADMIN_GUIDE.md)
- [Production Deployment Guide](docs/DEPLOYMENT.md)
- [Event-Day Hosting Checklist](docs/EVENT_CHECKLIST.md)
