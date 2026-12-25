# Event-Day Hosting Checklist (25 Dec 2026 • 8:00 PM IST)

- [ ] Verify PostgreSQL, Redis, backend, and frontend containers are healthy (`GET /api/health`)
- [ ] Run a 10-question dry run on `/host/:code`, `/play/:code`, and `/display/:code`
- [ ] Confirm HTTPS & `wss://` work from both laptop and mobile (4G/5G + Wi-Fi)
- [ ] Select the exact question count (10 / 20 / 30) on `/host/dashboard`
- [ ] Open `/display/:code` in full-screen Chrome and share tab on Google Meet
- [ ] Share the 6-character room code and join link in Google Meet chat
- [ ] Monitor house distribution balance (`|max - min| ≤ 1`) as participants join
- [ ] Lock registration before launching Question 1 (or leave open for latecomers)
- [ ] Keep `/host/:code` private — never screen-share the host control window!
- [ ] Export final results CSV immediately after clicking **End Quiz**
