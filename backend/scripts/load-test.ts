/**
 * Local Socket.IO Concurrency Load Test for GDGoC LDCE Magical Quiz
 * Usage:
 *   npx tsx scripts/load-test.ts --url http://localhost:4000 --room GDG26X --users 100
 *
 * Tests against a running local/authorized test server only.
 * Measures:
 *  - Join latency & house balance delta (|max - min|)
 *  - Concurrent WebSocket connection success/failures
 *  - Concurrent answer submissions within a 1-second window
 *  - Duplicate submission rejection accuracy
 *  - Memory usage summary
 */
import { io, Socket } from 'socket.io-client';

function getArg(name: string, fallback: string): string {
  const idx = process.argv.indexOf(`--${name}`);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

const BASE_URL = getArg('url', 'http://localhost:4000');
const ROOM_CODE = getArg('room', 'GDG26X');
const USER_COUNT = Number(getArg('users', '50'));
const ADMIN_EMAIL = getArg('email', process.env.ADMIN_EMAIL || 'host@gdgocldce.org');
const ADMIN_PASSWORD = getArg('password', process.env.ADMIN_PASSWORD || 'Hogwarts@2026!');

interface JoinedClient {
  name: string;
  token: string;
  house: string;
  socket: Socket;
}

async function httpJson(url: string, opts: RequestInit = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${body.error || 'Error'}`);
  return body;
}

async function run() {
  console.log(`\n=== GDGoC LDCE Load Test: ${USER_COUNT} concurrent wizards on room ${ROOM_CODE} ===`);
  const memStart = process.memoryUsage();

  // 1. Login as host to start a question
  const login = await httpJson(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  const hostToken = login.token;

  // 2. Join USER_COUNT participants concurrently
  const joinStart = Date.now();
  const houseCounts: Record<string, number> = {};
  let joinFailures = 0;

  const joinResults = await Promise.allSettled(
    Array.from({ length: USER_COUNT }, (_, i) =>
      httpJson(`${BASE_URL}/api/rooms/join`, {
        method: 'POST',
        body: JSON.stringify({
          displayName: `LoadWizard_${Date.now()}_${i + 1}`,
          roomCode: ROOM_CODE,
        }),
      }),
    ),
  );
  const joinElapsed = Date.now() - joinStart;

  const clients: JoinedClient[] = [];
  for (const r of joinResults) {
    if (r.status === 'fulfilled') {
      const h = r.value.participant.house?.name || 'None';
      houseCounts[h] = (houseCounts[h] || 0) + 1;
      const socket = io(BASE_URL, {
        transports: ['websocket'],
        reconnection: false,
      });
      clients.push({
        name: r.value.participant.displayName,
        token: r.value.token,
        house: h,
        socket,
      });
    } else {
      joinFailures++;
    }
  }

  const counts = Object.values(houseCounts);
  const balanceDelta = counts.length ? Math.max(...counts) - Math.min(...counts) : 0;
  console.log(`Join completed in ${joinElapsed}ms | Success: ${clients.length} | Failed: ${joinFailures}`);
  console.log(`House distribution:`, houseCounts, `| Balance delta (|max-min|): ${balanceDelta}`);

  // 3. Connect all sockets & join room
  const connectStart = Date.now();
  let socketFailures = 0;
  await Promise.all(
    clients.map(
      (c) =>
        new Promise<void>((resolve) => {
          const timeout = setTimeout(() => {
            socketFailures++;
            resolve();
          }, 10000);
          c.socket.on('connect', () => {
            c.socket.emit(
              'room:join',
              { roomCode: ROOM_CODE, token: c.token, role: 'PARTICIPANT' },
              (ack: any) => {
                clearTimeout(timeout);
                if (!ack?.ok) socketFailures++;
                resolve();
              },
            );
          });
          c.socket.on('connect_error', () => {
            clearTimeout(timeout);
            socketFailures++;
            resolve();
          });
        }),
    ),
  );
  console.log(`Sockets joined in ${Date.now() - connectStart}ms | Failures: ${socketFailures}`);

  // 4. Connect host socket & start Question 1
  const hostSocket = io(BASE_URL, { transports: ['websocket'] });
  const activeQuestion: any = await new Promise((resolve, reject) => {
    hostSocket.on('connect', () => {
      hostSocket.emit('room:join', { roomCode: ROOM_CODE, token: hostToken, role: 'HOST' }, (ack: any) => {
        if (!ack?.ok) return reject(new Error(ack?.error || 'Host join failed'));
        hostSocket.emit('host:start', { roomCode: ROOM_CODE }, (startAck: any) => {
          if (!startAck?.ok) return reject(new Error(startAck?.error || 'Host start failed'));
          resolve(startAck.data);
        });
      });
    });
  });

  console.log(`Started Q1 instanceId=${activeQuestion.instanceId} (${activeQuestion.options.length} options)`);

  // 5. Submit all answers simultaneously within a 1-second window
  const optId = activeQuestion.options[0]?.id;
  const latencies: number[] = [];
  let accepted = 0;
  let rejected = 0;

  await Promise.all(
    clients.map(
      (c) =>
        new Promise<void>((resolve) => {
          const delay = Math.floor(Math.random() * 800);
          setTimeout(() => {
            const t0 = Date.now();
            c.socket.emit(
              'answer:submit',
              {
                roomCode: ROOM_CODE,
                questionInstanceId: activeQuestion.instanceId,
                selectedOptionIds: optId ? [optId] : [],
                answerText: optId ? undefined : 'Test',
              },
              (ack: any) => {
                latencies.push(Date.now() - t0);
                if (ack?.ok) accepted++;
                else rejected++;
                resolve();
              },
            );
          }, delay);
        }),
    ),
  );

  // 6. Test duplicate submission rejection on first 10 clients
  let dupRejected = 0;
  await Promise.all(
    clients.slice(0, Math.min(10, clients.length)).map(
      (c) =>
        new Promise<void>((resolve) => {
          c.socket.emit(
            'answer:submit',
            {
              roomCode: ROOM_CODE,
              questionInstanceId: activeQuestion.instanceId,
              selectedOptionIds: optId ? [optId] : [],
              answerText: optId ? undefined : 'Test',
            },
            (ack: any) => {
              if (!ack?.ok) dupRejected++;
              resolve();
            },
          );
        }),
    ),
  );

  latencies.sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] || 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
  const p99 = latencies[Math.floor(latencies.length * 0.99)] || 0;
  const memEnd = process.memoryUsage();

  console.log('\n--- RESULTS ---');
  console.log(`Submissions Accepted: ${accepted} | Rejected: ${rejected}`);
  console.log(`Duplicate Tests Properly Rejected: ${dupRejected}/${Math.min(10, clients.length)}`);
  console.log(`Latency ms -> p50: ${p50}ms | p95: ${p95}ms | p99: ${p99}ms`);
  console.log(
    `Load runner RSS delta: ${Math.round((memEnd.rss - memStart.rss) / 1024 / 1024)} MB`,
  );

  // Cleanup connections
  for (const c of clients) c.socket.disconnect();
  hostSocket.disconnect();
  process.exit(0);
}

run().catch((err) => {
  console.error('Load test failed:', err);
  process.exit(1);
});
