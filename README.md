# Secrets App

A full-stack web application where authenticated users can anonymously share and discover secrets. Built with Node.js, Express, PostgreSQL, and Passport.js — featuring a premium glassmorphism UI with a white-theme split-panel design.

---

## Features

- User registration and login with hashed passwords (bcrypt)
- Google OAuth 2.0 sign-in
- Session-based authentication via Passport.js
- Anonymous secret submission and display
- Premium responsive UI — white glassmorphism, animated fluid wave, floating sign-in card

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js (ESM) |
| Framework | Express 4 |
| Templating | EJS |
| Database | PostgreSQL |
| Auth | Passport.js (Local + Google OAuth2) |
| Password hashing | bcrypt |
| Styling | Custom CSS (glassmorphism, CSS variables) |
| Fonts | Syne + DM Sans (Google Fonts) |

---

## Prerequisites

- Node.js v18+
- PostgreSQL running locally (or a remote instance)
- A Google Cloud project with OAuth 2.0 credentials

---

## Getting Started

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd Secret-Api-App-redesigned
```

### 2. Install dependencies

```bash
npm install
```

### 3. Set up the database

Create a PostgreSQL database and a `users` table:

```sql
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password TEXT,
  secret TEXT
);
```

> The `secret` column is added via `solution-queries.sql` — run it if your table already exists without it:
> ```bash
> psql -d your_database -f solution-queries.sql
> ```

### 4. Configure environment variables

Copy the example file and fill in your values:

```bash
cp .env.example .env
```

Edit `.env`:

```env
SESSION_SECRET=your_session_secret_here

PG_USER=your_postgres_username
PG_HOST=localhost
PG_DATABASE=your_database_name
PG_PASSWORD=your_postgres_password
PG_PORT=5432

GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
```

> **Google OAuth is optional.** Leave `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` blank to disable it — the app will start fine without them and email/password login will still work.

### 5. Configure Google OAuth

In your [Google Cloud Console](https://console.cloud.google.com/):

1. Create an OAuth 2.0 Client ID (Web application)
2. Add `http://localhost:3001` to **Authorised JavaScript origins**
3. Add `http://localhost:3001/auth/google/secrets` to **Authorised redirect URIs**

### 6. Run the app

```bash
node index.js
```

Visit [http://localhost:3001](http://localhost:3001)

---

## Routes

| Method | Route | Description |
|---|---|---|
| GET | `/` | Home / landing page |
| GET | `/login` | Login page |
| GET | `/register` | Registration page |
| POST | `/login` | Authenticate with email & password |
| POST | `/register` | Create a new account |
| GET | `/secrets` | View all secrets (auth required) |
| GET | `/submit` | Submit secret form (auth required) |
| POST | `/submit` | Save a new secret |
| GET | `/logout` | Log out and destroy session |
| GET | `/auth/google` | Initiate Google OAuth flow |
| GET | `/auth/google/secrets` | Google OAuth callback |

---

## Project Structure

```
Secret-Api-App-redesigned/
├── index.js                  # Main server — all routes, auth, DB logic
├── solution.js               # Reference solution
├── solution-queries.sql      # DB migration (adds secret column)
├── package.json
├── .env                      # Environment variables (not committed)
├── public/
│   └── css/
│       └── styles.css        # Main stylesheet (served statically)
├── css/
│   └── styles.css            # CSS mirror for EJS resolution
└── views/
    ├── home.ejs
    ├── login.ejs
    ├── register.ejs
    ├── secrets.ejs
    ├── submit.ejs
    └── partials/
        ├── header.ejs
        └── footer.ejs
```

---

## UI Design

The frontend was redesigned with a **white-theme glassmorphism** aesthetic inspired by a futuristic split-panel prototype:

- **Left panel** — bold WELCOME heading, animated fluid wave SVG (teal × silver × red), dark "Learn more" pill button, social icon row
- **Right panel** — frosted glass sign-in card with pill inputs, soft focus glow, floating animation
- **Consistent** across all pages: Home, Login, Register, Secrets, Submit
- **Responsive** — collapses to single-column on mobile

---

## Security Notes

- Passwords are hashed with bcrypt (10 salt rounds) — never stored in plain text
- Sessions use a secret key from `.env` — rotate this in production
- Google OAuth tokens are never stored; only the user's email is persisted
- Always use HTTPS and a strong `SESSION_SECRET` in production

---

## License

ISC
