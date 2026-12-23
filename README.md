# Podstrana Futsal Tournament: Backend

REST API and real-time server for the **Podstrana Futsal Tournament** (Malonogometni turnir Podstrana) website.

🌐 Live site: [malonogometniturnirpodstrana.hr](https://www.malonogometniturnirpodstrana.hr)
🖥️ Frontend repository: [podstrana-kickoff-tracker](https://github.com/mbulja/podstrana-kickoff-tracker)

## Features

- **Public API** for tournaments, categories, teams, players, matches, goals, cards, top scorers, the knockout bracket, news, sponsors, awards and the Hall of Fame
- **Live match updates** over Socket.IO: score changes are pushed to everyone watching a match or the live-matches list
- **Admin API** protected by JWT, with full management of seasons, categories, rounds, teams, players, matches, the bracket, awards and news
- **Bracket logic**: winners advance to the next round automatically
- **Season support**: teams, players, news and sponsors are tracked per tournament year
- **Image uploads** for team photos, news and sponsor logos via Cloudinary
- Passwords are hashed with bcrypt, and every query is parameterized

## Tech stack

- **Node.js** + **Express 5**
- **PostgreSQL** (hosted on Supabase) with the `pg` driver
- **Socket.IO** for real-time updates
- **JWT** + **bcrypt** for authentication
- **Multer** + **Cloudinary** for image uploads
- Deployed on **Render**

## Project structure

```
controllers/   request handlers (public, admin, news)
models/        database queries, one file per entity
routes/        public.js (/api/public), admin.js (/api/admin)
middleware/    JWT authentication for admin routes
data/          database schema and seed data for development
socketManager.js  Socket.IO rooms and live match events
app.js         application entry point
```

## Running locally

**Prerequisites:** Node.js 18+ and a PostgreSQL database.

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in the values:
   ```
   DATABASE_URL=postgresql://user:password@host:5432/dbname
   JWT_SECRET=<long random string>
   ADMIN_USERNAME=<admin username>
   ADMIN_PASSWORD=<admin password>
   CLOUDINARY_CLOUD_NAME=
   CLOUDINARY_API_KEY=
   CLOUDINARY_API_SECRET=
   ```
   Generate a `JWT_SECRET` with:
   ```bash
   node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
   ```
3. Create the database schema and, optionally, load sample data:
   ```bash
   psql "$DATABASE_URL" -f data/schema_dev.sql
   psql "$DATABASE_URL" -f data/seed_dev.sql
   ```
4. Create the first admin account from the `ADMIN_USERNAME` and `ADMIN_PASSWORD` values:
   ```bash
   node createAdmin.js
   ```
5. Start the server:
   ```bash
   npm run dev     # with auto-reload (nodemon)
   npm start       # production
   ```

## API overview

| Prefix | Access | Description |
|---|---|---|
| `/api/public/*` | Public | Read-only data: `tournaments`, `categories`, `teams`, `players`, `matches`, `top-scorers`, `bracket`, `news`, `sponsors`, `awards`, `hall-of-fame` and more |
| `/api/admin/login` | Public | Returns a JWT for admin users |
| `/api/admin/*` | JWT | Create, update and delete tournament data, enter live match events, upload images |

### Socket.IO events

| Client emits | Server emits | Purpose |
|---|---|---|
| `join:match` `{ matchId }` | `match:update` | Live updates for a single match |
| `join:live-matches` | `matches:update` | Updates for all live matches |
