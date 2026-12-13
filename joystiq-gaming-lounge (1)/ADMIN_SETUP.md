# JOYSTIQ Admin Dashboard Setup Guide

The JOYSTIQ Admin Dashboard is built into the application with server-side authentication, live slot management, walk-in booking creation, hourly and discounted multi-hour pricing controls, Special Group Deals management, and custom brand logo uploads.

---

## How to Open the Admin Dashboard

- **Direct URL:** Open `<your-app-url>/#admin` in your browser.
- **Footer Link:** Scroll to the bottom copyright bar and click **Staff**.

---

## Setup Options (Choose One)

### Option 1 — One-Time Browser Setup (Fastest)

1. Start the server (`npm run dev` or `npm start`).
2. Open `/#admin` (or click **Staff** in the bottom footer).
3. On first visit, you will see the **First-Run Admin Setup** screen.
4. Create an owner password (8–128 characters) and click **Create Admin Access**.
5. The server stores a salted `scrypt` password hash in `data/joystiq.db` and locks first-run claiming so no one else can claim admin access.

---

### Option 2 — CLI Setup or Password Reset

Run the interactive setup script from the project root:

```bash
# Check database & admin setup status
npm run setup:admin -- --status

# Initialize database defaults and set the admin password interactively
npm run setup:admin

# Reset a forgotten admin password
npm run setup:admin -- --reset
```

*(If using Bun, replace `npm run` with `bun run`.)*

---

### Option 3 — Environment Variable (Recommended for Production / Cloud Run)

Configure these environment variables in your hosting Secrets panel (never commit real secrets to Git; see `.env.example`):

- `ADMIN_PASSCODE` — Server-side admin password. When set, first-run browser claiming is disabled and `/api/admin/login` validates directly against `ADMIN_PASSCODE`.
- `ADMIN_SESSION_SECRET` *(optional)* — Random 32+ byte secret used to sign Admin session Bearer tokens across server restarts.

---

## What You Can Manage Inside the Dashboard

1. **Overview:** Today's live floor status across PS5 (2 players), PS4 shared 4-controller pool (2 consoles / 4 players), and Gaming PC (1 station), plus daily revenue metrics.
2. **Bookings & Walk-Ins:** Filter bookings by date/status, create walk-in reservations with atomic conflict checks, mark sessions paid/completed/cancelled, or remove entries.
3. **Slot Blocks:** Block specific hours or partial controller units for maintenance or private tournaments.
4. **Pricing & Group Deals:** Update hourly rates, 2–4 hour discounted package prices, extended-duration (>4h) pricing rules, and create/toggle/delete Special Group Deals.
5. **Brand Logo:** Upload a custom PNG/WebP/JPEG logo (or reset back to the official transparent JOYSTIQ logo).
