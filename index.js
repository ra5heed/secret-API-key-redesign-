import express from "express";
import bodyParser from "body-parser";
import pg from "pg";
import bcrypt from "bcryptjs";          // pure-JS — no native .node binary, works on Vercel
import passport from "passport";
import { Strategy } from "passport-local";
import GoogleStrategy from "passport-google-oauth2";
import session from "express-session";
import env from "dotenv";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

env.config();

// ── ESM-safe __dirname ────────────────────────────────────────────────────────
const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);

const app = express();
const saltRounds = 10;

// ── Session ───────────────────────────────────────────────────────────────────
app.use(
  session({
    secret: process.env.SESSION_SECRET || "fallback-dev-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
      // Vercel runs behind HTTPS — required for session cookies to be sent
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 1000 * 60 * 60 * 24, // 24 hours
    },
  })
);

app.use(bodyParser.urlencoded({ extended: true }));

// Absolute path prevents "cannot find static files" on Vercel
app.use(express.static(join(__dirname, "public")));

app.use(passport.initialize());
app.use(passport.session());

// ── Database — Pool instead of Client ────────────────────────────────────────
// pg.Client keeps ONE persistent TCP connection which dies between
// serverless invocations. pg.Pool creates connections on demand — safe on Vercel.
const db = new pg.Pool({
  user:     process.env.PG_USER,
  host:     process.env.PG_HOST,
  database: process.env.PG_DATABASE,
  password: process.env.PG_PASSWORD,
  port:     Number(process.env.PG_PORT) || 5432,
  // Required when connecting to Supabase / Neon / any managed Postgres on Vercel
  ssl: process.env.PG_SSL === "true" ? { rejectUnauthorized: false } : false,
  max: 5,              // keep pool small for serverless
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 5000,
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.get("/", (req, res) => res.render("home.ejs"));
app.get("/login", (req, res) => res.render("login.ejs"));
app.get("/register", (req, res) => res.render("register.ejs"));

app.get("/logout", (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);
    res.redirect("/");
  });
});

app.get("/secrets", async (req, res, next) => {
  if (!req.isAuthenticated()) return res.redirect("/login");
  try {
    const result = await db.query(
      "SELECT secret FROM users WHERE secret IS NOT NULL"
    );
    res.render("secrets.ejs", { secrets: result.rows });
  } catch (err) {
    next(err);
  }
});

app.get("/submit", (req, res) => {
  if (!req.isAuthenticated()) return res.redirect("/login");
  res.render("submit.ejs");
});

// ── Google OAuth ──────────────────────────────────────────────────────────────
app.get("/auth/google", (req, res, next) => {
  if (!process.env.GOOGLE_CLIENT_ID) {
    return res.redirect("/login?error=google-not-configured");
  }
  passport.authenticate("google", { scope: ["profile", "email"] })(req, res, next);
});

app.get(
  "/auth/google/secrets",
  passport.authenticate("google", {
    successRedirect: "/secrets",
    failureRedirect: "/login",
  })
);

// ── Auth POST routes ──────────────────────────────────────────────────────────
app.post(
  "/login",
  passport.authenticate("local", {
    successRedirect: "/secrets",
    failureRedirect: "/login",
  })
);

app.post("/register", async (req, res, next) => {
  const email    = req.body.username;
  const password = req.body.password;

  try {
    const existing = await db.query(
      "SELECT id FROM users WHERE email = $1",
      [email]
    );

    if (existing.rows.length > 0) {
      return res.redirect("/login");
    }

    const hash   = await bcrypt.hash(password, saltRounds);
    const result = await db.query(
      "INSERT INTO users (email, password) VALUES ($1, $2) RETURNING *",
      [email, hash]
    );

    req.login(result.rows[0], (err) => {
      if (err) return next(err);
      res.redirect("/secrets");
    });
  } catch (err) {
    next(err);
  }
});

app.post("/submit", async (req, res, next) => {
  if (!req.isAuthenticated()) return res.redirect("/login");
  try {
    await db.query(
      "UPDATE users SET secret = $1 WHERE email = $2",
      [req.body.secret, req.user.email]
    );
    res.redirect("/secrets");
  } catch (err) {
    next(err);
  }
});

// ── Passport — Local strategy ─────────────────────────────────────────────────
passport.use(
  "local",
  new Strategy(async (username, password, cb) => {
    try {
      const result = await db.query(
        "SELECT * FROM users WHERE email = $1",
        [username]
      );
      if (result.rows.length === 0) return cb(null, false);

      const user  = result.rows[0];
      const valid = await bcrypt.compare(password, user.password);
      return valid ? cb(null, user) : cb(null, false);
    } catch (err) {
      return cb(err);
    }
  })
);

// ── Passport — Google strategy (only when credentials are set) ────────────────
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  // callbackURL reads from env so it works on both localhost and Vercel
  const callbackURL =
    process.env.GOOGLE_CALLBACK_URL ||
    "http://localhost:3001/auth/google/secrets";

  passport.use(
    "google",
    new GoogleStrategy(
      {
        clientID:       process.env.GOOGLE_CLIENT_ID,
        clientSecret:   process.env.GOOGLE_CLIENT_SECRET,
        callbackURL,
        userProfileURL: "https://www.googleapis.com/oauth2/v3/userinfo",
      },
      async (accessToken, refreshToken, profile, cb) => {
        try {
          const result = await db.query(
            "SELECT * FROM users WHERE email = $1",
            [profile.email]
          );
          if (result.rows.length === 0) {
            const newUser = await db.query(
              "INSERT INTO users (email, password) VALUES ($1, $2) RETURNING *",
              [profile.email, "google-oauth"]
            );
            return cb(null, newUser.rows[0]);
          }
          return cb(null, result.rows[0]);
        } catch (err) {
          return cb(err);
        }
      }
    )
  );
  console.log("✅  Google OAuth strategy registered.");
} else {
  console.warn("⚠️  GOOGLE_CLIENT_ID not set — Google OAuth disabled.");
}

// ── Serialize / Deserialize ───────────────────────────────────────────────────
passport.serializeUser((user, cb)   => cb(null, user));
passport.deserializeUser((user, cb) => cb(null, user));

// ── Global error handler ──────────────────────────────────────────────────────
// Catches any error passed to next(err) — prevents raw 500s on Vercel
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err.message);
  res.status(500).render("error.ejs", {
    message: "Something went wrong. Please try again.",
  });
});

// ── Start (local dev only) ────────────────────────────────────────────────────
// Vercel does NOT call app.listen() — it imports the default export instead.
// The if-guard below means this file works both locally AND on Vercel.
if (process.env.NODE_ENV !== "production") {
  const port = process.env.PORT || 3001;
  app.listen(port, () => {
    console.log(`🚀  Server running → http://localhost:${port}`);
  });
}

// ── Vercel serverless export ──────────────────────────────────────────────────
export default app;
