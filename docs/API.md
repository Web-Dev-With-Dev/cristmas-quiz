# REST API Documentation

Base URL: `/api`

## Health
- `GET /api/health` — Returns server, PostgreSQL, and Redis status.

## Auth (Host/Admin)
- `POST /api/auth/login` — Body: `{ email, password }`. Sets HTTP-only `gdgoc_admin_token` cookie and returns JWT token.
- `POST /api/auth/logout` — Clears admin session cookie.
- `GET /api/auth/me` — Requires host auth. Returns current admin profile.

## Rooms & Participants (Public / Session)
- `GET /api/rooms/:code` — Returns public room metadata, event mode, status, and house counts.
- `POST /api/rooms/join` — Body: `{ displayName, roomCode }`. Atomically allocates a balanced house (if `HOUSE` mode), creates `Participant` + `ParticipantSession`, sets HTTP-only cookie, returns JWT token.
- `GET /api/rooms/:code/state` — Restores current room & question snapshot for reconnection/refresh.
- `GET /api/rooms/:code/leaderboard` — Returns normalized house standings and individual rankings.

## Events (Host Only)
- `GET /api/events` — List host's events.
- `POST /api/events` — Create event with generated 6-character room code, 4 houses, and 3 default rounds.
- `GET /api/events/:id` — Full event details including questions, participants, and leaderboard.
- `PATCH /api/events/:id` — Update event mode, scoring, `registrationOpen`, `isLocked`, `status`.
- `GET /api/events/:id/qr?origin=...` — Generate QR code Data URL for participation link.
- `DELETE /api/events/:id/participants/:participantId` — Remove participant and invalidate session.

## Questions (Host Only)
- `POST /api/questions/event/:eventId` — Create question.
- `PUT /api/questions/:questionId` — Edit question or toggle `isSelected`.
- `DELETE /api/questions/:questionId` — Delete question.
- `POST /api/questions/event/:eventId/select-count` — Quick-select first N questions (e.g., 10 or 30).
- `POST /api/questions/event/:eventId/import-json` — Bulk import array of questions.
- `POST /api/questions/event/:eventId/import-csv` — Bulk import CSV (`prompt,optionA,optionB,optionC,optionD,correctLabel,category,difficulty,timerSeconds,explanation`).

## Exports (Host Only)
- `GET /api/export/event/:eventId/csv` — Download final leaderboard as CSV.
