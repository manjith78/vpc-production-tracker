# Deploying VPC (your updated copy)

Everything runs from the web — you don't need to install anything on your
laptop except Git (to push code to GitHub). No database software to
download; Neon and Vercel are both fully web-based.

You'll end up with **two separate Vercel projects** from this one repo:
one for the frontend (React), one for the backend (Flask API). This
mirrors how the app was already set up (frontend on Vercel, backend on
Render) — we're just moving the backend from Render to Vercel too, and
swapping SQLite for a real hosted Postgres database.

---

## 1. Push this code to your own GitHub repo

1. Create a new empty repo on GitHub (e.g. `vpc`).
2. In a terminal, inside this project folder:
   ```
   git init
   git add .
   git commit -m "Add frequent-value suggestions and machine management"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/vpc.git
   git push -u origin main
   ```

## 2. Create your Postgres database (Neon)

1. Go to https://neon.tech and sign up (free tier is enough).
2. Create a new project. Any region close to you is fine.
3. On the project dashboard, go to **Connection Details** and copy the
   **pooled** connection string (it usually has `-pooler` in the hostname —
   this matters, since Vercel functions open a fresh connection per
   request, and the pooled string is built for that).
4. Keep this tab open — you'll paste this string into Vercel in step 3.

The database tables (`entries`, `users`, `machines`) and the default
`admin` login are created automatically the first time the backend runs
— you don't need to run any SQL yourself.

## 3. Deploy the backend to Vercel

1. Go to https://vercel.com, sign in (GitHub login is easiest), and click
   **Add New → Project**.
2. Import your `vpc` GitHub repo.
3. Under **Root Directory**, click Edit and select `backend`. This tells
   Vercel this project only cares about the `backend/` folder.
4. Before deploying, open **Environment Variables** and add:
   - `DATABASE_URL` = the pooled Neon connection string from step 2
   - `JWT_SECRET` = any long random string (e.g. mash your keyboard for 30+ characters)
5. Click **Deploy**.
6. Once deployed, note the project's URL, e.g. `https://vpc-backend.vercel.app`.
7. Visit `https://vpc-backend.vercel.app/` in your browser — you should see
   `Backend is running!`. That confirms the database connected and tables
   were created.

## 4. Deploy the frontend to Vercel

1. Back on Vercel, **Add New → Project** again, same GitHub repo.
2. This time set **Root Directory** to `frontend`.
3. Vercel should auto-detect Vite. Leave build settings as default.
4. Add an environment variable:
   - `VITE_API_BASE_URL` = your backend URL + `/api`, e.g.
     `https://vpc-backend.vercel.app/api`
5. Click **Deploy**.

That's it — your frontend URL (e.g. `https://vpc.vercel.app`) is your live app.

## 5. Log in

Default login is still:
- Username: `admin`
- Password: `admin123`

Change this immediately from the **Change Password** page once you're in,
since it's a well-known default.

---

## What changed under the hood

- **Database**: SQLite file → Postgres (Neon). Data now persists properly
  across deployments and serverless function calls.
- **Backend hosting**: Flask now runs as a Vercel serverless function
  (`backend/api/index.py`) instead of a long-running Render server. Every
  request spins it up on demand — this is normal and fine for an app like
  this.
- **New: frequent-value suggestions.** Job, Description, Operator, Helper,
  Processed By, and Invoice Number fields now show a dropdown of your most
  used values (like Tally), so you can click instead of retyping. It
  learns from whatever's already in your `entries` table.
- **New: Machines page.** A new "Machines" tab in the navbar lets you add
  or remove machines from the dropdown used in Add Entry / All Entries.
  Removing a machine from this list doesn't touch any entries already
  saved with that machine name.
- Everything else — UI, login flow, All Entries, Search, Jobs, Excel
  upload — is unchanged.

## If something goes wrong

- **Backend shows an error instead of "Backend is running!"**: double-check
  `DATABASE_URL` is the pooled Neon string and includes `?sslmode=require`
  at the end.
- **Frontend loads but login fails / network error**: double-check
  `VITE_API_BASE_URL` on the frontend project points to the correct backend
  URL and ends in `/api`.
- **Redeploying after an env var change**: Vercel requires a redeploy for
  new environment variables to take effect (Project → Deployments → ⋯ →
  Redeploy).
