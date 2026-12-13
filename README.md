# SatHub Pre-Live Trainer

Classroom simulator for practicing SatHub workflows **before** students work on a live hub.

**Alpha Nichi Telecoms** — 2026 Satellite Training for Defence Space Administration, Nigeria (14–18 December 2026).

Includes a branded event landing page, **Student Portal**, **Faculty (lecturer) Portal**, profile management, **ACL**-gated Sandbox / Guided labs, and a **Classroom** module (assignments + timed quizzes).

## Run locally

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

```bash
npm run build
npm run preview
```

## Production deploy

### Static hosting

```bash
npm ci
npm run build
```

Serve the `dist/` folder with any static host (Azure Static Web Apps, Netlify, S3+CloudFront, IIS, nginx). SPA fallback must route unknown paths to `index.html`.

### Docker (nginx + security headers)

```bash
docker build -t alphainichi-sathub-trainer .
docker run --rm -p 8080:80 alphainichi-sathub-trainer
```

Open `http://localhost:8080`.

### Environment

Copy [`.env.example`](.env.example). Production defaults live in [`.env.production`](.env.production):

| Variable | Purpose |
|----------|---------|
| `VITE_SHOW_DEMO_ACCOUNTS` | Demo login fillers (off in production) |
| `VITE_SEED_DEMO_ACCOUNTS` | Seed demo lecturer/student accounts (dev default on, prod default off) |
| `VITE_SEED_FACULTY_PASSWORD` / `VITE_SEED_STUDENT_PASSWORD` | Per-deployment seed passwords (override documented defaults) |
| `VITE_FACULTY_SETUP_CODE` | Gates first-run faculty account creation when the roster is empty |
| `VITE_ALLOW_SELF_REGISTER` | Student self-registration |
| `VITE_SESSION_TTL_HOURS` | Sliding session lifetime |
| `VITE_MIN_PASSWORD_LENGTH` | Password policy (default 8) |
| `VITE_MAX_QUIZ_ATTEMPTS` | Quiz attempt cap per student (default 5) |

## Demo accounts (development)

| Role | Username | Password |
|------|----------|----------|
| Faculty | `lecturer` | `faculty123` |
| Student | `student` | `student123` |

Demo fillers are **hidden in production builds**, and demo accounts are **not seeded in production** unless `VITE_SEED_DEMO_ACCOUNTS=true`. Deployers should either set `VITE_SEED_*_PASSWORD` overrides or leave seeds off and use `VITE_FACULTY_SETUP_CODE` — the first visit then shows a setup screen to create the initial faculty account. Passwords are stored as **PBKDF2-SHA-256 hashes** (210k iterations) on-device (localStorage), not plaintext.

## Classroom flow

1. Sign in (student or faculty).
2. **Student Portal** — profile, lab progress, Classroom, open trainer.
3. **Faculty Portal** — roster, ACL, Classroom management, open trainer.
4. **Sandbox** / **Guided labs** as ACL allows.

### Assignments & quizzes

- Faculty create/edit/publish/close and grade.
- Students cannot submit after due date or when closed.
- Quizzes enforce a countdown; time-up auto-submits.

## ACL permissions

- `sandbox:enter`, `labs:enter`, `labs:assess`
- `profile:edit`
- `users:view`, `users:manage`
- `progress:view_own`, `progress:view_all`, `progress:reset`
- `trainer:enter`
- `classroom:view`, `classroom:submit`, `classroom:manage`, `classroom:grade`

## Production notes

- This is a **training simulation SPA**, not vendor NMS and not a multi-tenant SaaS backend.
- Auth, profiles, ACL, classroom content, and progress use **browser localStorage** (offline classroom). Suitable for lab PCs; not a replacement for enterprise identity.
- Data-store mutations enforce ACL inside the store (not just in UI): classroom, LMS, roster, and progress APIs all validate the caller's permissions.
- Sessions carry an unguessable token bound to the user record, expire after the configured TTL (default 12 hours) with sliding renewal, and are invalidated on password change or account disable.
- Sign-in is rate-limited (lockout after repeated failures) and returns a generic error — no user enumeration.
- Quiz answer keys are stored as digests, not plaintext `correctIndex` values.
- nginx image ships CSP (including `frame-src` for YouTube embeds), HSTS, frame denial, nosniff, `server_tokens off`, and long-cache hashed assets.
- Use HTTPS at the edge (load balancer / reverse proxy) in real classroom networks.

## CI

GitHub Actions builds on push/PR (see [`.github/workflows/ci.yml`](.github/workflows/ci.yml)).
