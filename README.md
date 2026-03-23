# GateReady — Live TSA Wait Times

A mobile-first TSA wait time dashboard. Users can track their airports, view per-checkpoint breakdowns, hourly patterns, PreCheck/CLEAR availability, and local tips.

## Deploy in 5 steps

### 1. Create a GitHub repo
- Go to github.com → New repository
- Name it something like `tsa-dashboard`
- Keep it Public, no README needed (you already have one)

### 2. Push these files
```bash
git init
git add .
git commit -m "Initial deploy"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/tsa-dashboard.git
git push -u origin main
```

### 3. Connect to Vercel
- Go to vercel.com → Add New → Project
- Import your GitHub repo
- Framework Preset: **Other** (this is plain HTML/JS — no build step needed)
- Root Directory: `/` (leave as default)
- Click **Deploy**

That's it. Vercel detects the `vercel.json` and serves `index.html` automatically.

### 4. Optional: Custom domain
- In Vercel → Project → Settings → Domains
- Add your domain and follow the DNS instructions

---

## File structure
```
index.html    — App shell and HTML structure
style.css     — All styles
airports.js   — Airport data (edit this to add more airports or update wait times)
app.js        — All app logic (rendering, modals, localStorage)
vercel.json   — Vercel deployment config
```

## Adding more airports
Open `airports.js` and add a new entry to `AIRPORT_DB` following the existing format. Then add the code to `POPULAR_SUGGESTIONS` if you want it to appear as a quick-add chip.

## Notes
- Wait times are static demo data. To wire up live data, replace the `wait` and `status` fields in `AIRPORT_DB` with an API call in `app.js`.
- User airport lists are persisted in `localStorage` — no backend needed.
- The app is a PWA-ready static site. No Node.js, no build tools, no dependencies.
