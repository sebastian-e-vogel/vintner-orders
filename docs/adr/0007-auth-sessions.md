# 0007. Users, sessions and sign-in

Status: accepted

## Context
Phase 3 of the roadmap adds login and roles. Per ADR 0006 the browser never calls the API: Next calls it server-side. So identity has to cross two hops.

## Decision
- Library: the official `@nestjs/authentication` (1.0). Passwords use its `PasswordHasher` (scrypt). Sign-in is rate-limited with `@nestjs/throttler`.
- Roles: `sales_rep` and `admin`, one per user. Users live in `app_user` (`user` is reserved in Postgres): unique lowercase email, name, password hash, role, `sales_rep_id`. Two database constraints: a `sales_rep` has exactly one `sales_rep_id`, an `admin` has none; and `sales_rep_id` is unique, so a rep has at most one user.
- Users are created only by the seeds. There is no signup, password reset or user management. Every seeded user has the password in `SEED_USER_PASSWORD`; the seeds fail when it is missing. The scale seed hashes it once and shares the hash.
- Sessions live in Postgres (`app_session`, through a TypeORM `SessionStore`). The table stores the SHA-256 of the token, never the token. Idle timeout 8 h, absolute lifetime 7 days. Deleting a user deletes their sessions.
- Endpoints: `POST /auth/sign-in` (public), `POST /auth/sign-out` (204), `GET /auth/me`. A wrong password and an unknown email give the same 401 body, and an unknown email costs the same time as a wrong password.
- Throttling: 5 sign-in attempts per minute, keyed by the lowercased, trimmed email. Not by IP, because every sign-in reaches the API from the Next server, so all users would share one bucket. The cost is that someone can lock out a known email for a minute; there is no per-IP limit.
- Emails are trimmed and lowercased by the contract and the seeds (no `citext`).
- The authentication guard is global: every endpoint needs a session except `POST /auth/sign-in` and `GET /health`, which carry `@Public()`. `/docs` is served by Swagger outside Nest's guard, so it needs no marker. Every other handler documents the cookie and a 401. `@Roles(...)` restricts a handler to those roles and applies its own guard, which Nest runs after the global one, so the session is always checked first. A handler without `@Roles` accepts any signed-in user. Everyone signed in can read the inventory policy; only an admin can change it (403 otherwise, before the body is validated).
- Rep-owned data uses the signed-in user's `salesRepId`. An admin has no sales rep, so they choose one: `POST /order-requests` needs `salesRepId` from an admin and rejects it (400) from a sales rep, and `GET /recent-wines?salesRepId=` follows the chosen rep (`[]` without it, 404 for an unknown rep, 400 from a sales rep). `GET /sales-reps` lists the reps and is admin-only.
- A sign-in request that carries an existing session cookie replaces only that session; the user's other sessions stay valid.

## How identity crosses the two hops
1. Browser to Next: the browser holds a cookie that Next sets and reads. Next decides its attributes.
2. Next to API: Next sends the credentials to `POST /auth/sign-in`, reads the session token from the response `Set-Cookie`, and sets its own cookie from it. On later server-side calls Next forwards that token to the API as a `Cookie` header.
- The API cookie keeps the package defaults: name `__Host-sid`, `HttpOnly`, `Secure`, `SameSite=Lax`, path `/`. Browsers accept it on `http://localhost`, and Node clients (Next's `fetch`, supertest) ignore `Secure`, so it works over plain HTTP in dev and tests. Tests send `Cookie: __Host-sid=<token>` explicitly instead of using a cookie jar.
- The package ignores the session cookie on a cross-origin POST/PUT/PATCH/DELETE and refuses a cross-origin sign-in with 403. Server-side requests from Next carry no `Origin` header, so they are not affected.

## Consequences
- Sign-out and expiry are enforced by the API, not by a cookie lifetime.
- Next must treat the session as opaque: forward it, and send the user to the login page on a 401. A stale cookie stays until the next sign-in overwrites it, because cookies cannot be changed while rendering.
- Alternatives rejected: JWTs (cannot be revoked at sign-out), an in-memory session store (the package refuses it in production), a throttle key by IP.
