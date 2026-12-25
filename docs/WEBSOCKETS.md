# WebSocket Events Documentation (Socket.IO)

## Client → Server Events

| Event | Auth | Payload | Acknowledgement |
| --- | --- | --- | --- |
| `room:join` | `PARTICIPANT`, `HOST`, or `DISPLAY` | `{ roomCode, token?, tabId?, role }` | `{ ok, data: RoomState }` |
| `room:reconnect` | `PARTICIPANT` | `{ roomCode, token?, tabId?, role }` | `{ ok, data: RoomState }` |
| `participant:ready` | `PARTICIPANT` | `{ roomCode, isReady }` | `{ ok, data: { isReady } }` |
| `answer:submit` | `PARTICIPANT` | `{ roomCode, questionInstanceId, selectedOptionIds, answerText? }` | `{ ok, data: { answerId, submittedAt, responseCount } }` |
| `host:start` | `HOST` | `{ roomCode }` | `{ ok, data: SanitizedQuestion }` |
| `host:nextQuestion` | `HOST` | `{ roomCode, questionIndex? }` | `{ ok, data: SanitizedQuestion }` |
| `host:pause` | `HOST` | `{ roomCode }` | `{ ok, data: { remainingMs } }` |
| `host:resume` | `HOST` | `{ roomCode }` | `{ ok, data: { deadlineAt } }` |
| `host:reveal` | `HOST` | `{ roomCode }` | `{ ok, data: { reveal, leaderboard } }` |
| `host:showLeaderboard` | `HOST` | `{ roomCode, showLeaderboard }` | `{ ok, data: { shown, leaderboard } }` |
| `host:end` | `HOST` | `{ roomCode }` | `{ ok, data: Leaderboard }` |

## Server → Client Events

| Event | Audience | Description |
| --- | --- | --- |
| `room:joined` | Joining socket | Initial room snapshot |
| `connection:restored` | Reconnecting socket | Restored state, remaining time, submission lock |
| `room:state` | Host/Display | Full state snapshot |
| `participant:count` | Whole room | `{ total, connected, disconnected, ready, houses[] }` |
| `house:assigned` | Participant | Assigned house info for Sorting Hat reveal |
| `quiz:started` | Whole room | Signals lobby transition to live quiz |
| `question:started` | Whole room | Sanitized question (NO correct answers) + server `startedAt`, `deadlineAt`, `serverNow` |
| `answer:accepted` | Submitting socket | Atomic persistence confirmation |
| `answer:rejected` | Submitting socket | Rejection reason (`DUPLICATE_ANSWER`, `DEADLINE_EXPIRED`, `QUIZ_PAUSED`, etc.) |
| `answer:progress` | Whole room | Live submission count (no correctness leaked) |
| `host:answerStats` | Host only | Live option distribution bars & correct count |
| `question:closed` | Whole room | Auto-closed by server timer expiration |
| `question:result` | Whole room | Revealed correct answer(s), explanation, and stats |
| `leaderboard:updated` | Whole room | Normalized house standings & individual rankings |
| `quiz:paused` / `quiz:resumed` | Whole room | Timer freeze/resume with updated deadline |
| `quiz:finished` | Whole room | Final House Cup results |
