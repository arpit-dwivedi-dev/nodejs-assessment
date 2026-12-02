# Insurance Policy API

Node.js assessment built with Express and MongoDB.

## Run it

You need Node.js 20.19+ and MongoDB.

```bash
npm install
cp .env.example .env    # Windows: copy .env.example .env
docker compose up -d      # skip if MongoDB is already running on localhost:27017
npm start
```

Open http://localhost:3000/api/docs to try the APIs in Swagger.

## Task 1

| What | Endpoint |
|---|---|
| Upload the CSV/XLSX  | `POST /api/upload` (form field `file`) |
| Search policies by username |  `GET /api/policies/search?username=Lura` |
| Policies grouped by user | `GET /api/policies/aggregate?page=1&limit=20`  |

The upload is parsed and saved in a worker thread, 1,000 rows at a time. Rows without a policy number, first name, category or carrier are skipped and listed in the response. Uploading the same file again doesn't create duplicates.

Each entity has its own collection: `agents`, `users`, `accounts`, `lobs`, `carriers` and `policies`. The sample sheet gives 3 agents, 1,198 users, 1,198 accounts, 19 LOBs, 46 carriers and 1,198 policies.

## Task 2

**CPU restart.** The server checks its CPU every second. If it stays at 70% or more for 3 seconds, a new server is started, and the old one finishes its open requests before it shuts down, so no request is lost. CPU used by an upload doesn't count, so an import is never cut off.

To see it, set `ENABLE_LOAD_TEST=true` in `.env`, note the `pid` from `GET /api/cpu`, call `POST /api/cpu/load` with `{ "seconds": 10 }`, and check `GET /api/cpu` again. The `pid` will have changed.

**Scheduled messages.** `POST /api/scheduled-messages`

```json
{ "message": "Policy renewal reminder", "day": "tomorrow", "time": "10:00", "timezone": "Asia/Kolkata" }
```

`day` can be a date (`2026-12-05`), a weekday (`friday`), `today` or `tomorrow`. `time` is 24-hour (`HH:mm`). `timezone` is optional.

The message is saved straight away and inserted into the `messages` collection at that time. Pending messages are kept in MongoDB, so a restart doesn't lose them. `GET /api/scheduled-messages` and `GET /api/messages` list them.

## Tests

```bash
npm test
```

Set `TEST_MONGODB_URI=mongodb://localhost:27017` to use your own MongoDB. Otherwise the tests download a temporary one on the first run.

## Notes

- The sheet has no username column, so search uses `firstname`, which holds the full name.
- Users are matched by name and email, because some people in the sheet share an email.
- Each policy also stores its `agentId`, so agents are linked to the policies they wrote.
