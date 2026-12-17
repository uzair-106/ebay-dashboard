# Deployment Guide — Multi-Account eBay Seller Monitoring Dashboard

This project uses **Neon PostgreSQL** for storage and is structured so **Vercel** can host both `/frontend` and `/backend` for your initial 5–10 accounts, with a clean migration path to a **Hostinger VPS** if you later need persistent background workers or higher-frequency syncs.

---

## 1. Database Setup (Neon PostgreSQL)

1. Create a Neon project and copy the **pooled** connection string (`?sslmode=require`).
2. Run all SQL migrations and (optionally) the 5-account sample seed:
   ```bash
   cd backend
   npm install
   npm run db:migrate
   npm run db:seed
   ```

---

## 2. Initial Deployment on Vercel (Recommended for 5–10 Accounts)

Deploy `/backend` and `/frontend` as two Vercel projects from the same repository:

### A. Backend Project (`/backend`)
- **Root Directory:** `backend`
- **Entrypoint:** `backend/api/index.ts` (configured via `backend/vercel.json`)
- **Environment Variables:**
  - `NODE_ENV=production`
  - `DATABASE_URL=<your-neon-pooled-url>`
  - `ENCRYPTION_KEY=<64-hex-char-key>` (generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
  - `CORS_ORIGIN=https://<your-frontend-domain>.vercel.app`
  - `FRONTEND_URL=https://<your-frontend-domain>.vercel.app`
  - `EBAY_ENV=production` (or `sandbox`)
  - `EBAY_CLIENT_ID=<your-ebay-client-id>`
  - `EBAY_CLIENT_SECRET=<your-ebay-client-secret>`
  - `EBAY_REDIRECT_URI=<the-RuName-configured-in-the-eBay-Developer-Portal>`
    *(The RuName points to the backend callback URL in eBay; do not put the callback URL itself here.)*
  - `ENABLE_BACKGROUND_CRON=false` *(On Vercel Hobby plan, use an external free cron like cron-job.org to ping `GET /api/sync/run-due` every 30 min with `Authorization: Bearer <CRON_SECRET>`, or trigger it from `/settings`)*
  - `CRON_SECRET=<random-secret>` *(Used as `Authorization: Bearer <CRON_SECRET>` for `/api/sync/run-due`)*

### B. Frontend Project (`/frontend`)
- **Root Directory:** `frontend`
- **Framework Preset:** Next.js
- **Environment Variables:**
  - `NEXT_PUBLIC_API_URL=https://<your-backend-domain>.vercel.app/api`

---

## 3. Scaling Migration Path: Moving Backend & Worker to Hostinger VPS

When you outgrow serverless timeouts or want continuous high-frequency background syncs:

1. **Provision Node.js 20+ & PM2 on Hostinger VPS:**
   ```bash
   npm install -g pm2
   ```
2. **Clone & Build Backend:**
   ```bash
   cd backend
   npm ci
   npm run build
   ```
3. **Configure `backend/.env`:**
   - Keep the exact same Neon `DATABASE_URL` and `ENCRYPTION_KEY` (zero database migration needed).
   - Keep `EBAY_REDIRECT_URI` set to the RuName configured in the eBay Developer Portal. If your callback domain changes, update the destination URL behind that RuName in the portal.
   - Set `ENABLE_BACKGROUND_CRON=false` if running the dedicated PM2 worker (`ecosystem.config.cjs`), or `true` if running a single process.
4. **Start API + Persistent Sync Worker with PM2:**
   ```bash
   pm2 start ecosystem.config.cjs
   pm2 save
   ```
   This runs `dist/server.js` (REST API) and `dist/jobs/worker.js` (calling `runDueAccountSyncs()` on `SYNC_INTERVAL_MINUTES`).
5. **Point Frontend to VPS:**
   - Update `NEXT_PUBLIC_API_URL=https://api.yourdomain.com/api` in Vercel Frontend settings (or host Next.js on the same VPS behind Nginx).
