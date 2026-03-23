# GateReady — Live TSA Wait Times

Real-time TSA security wait times using the **free US government MyTSA API**.  
No API key. No account. No cost. Ever.

## File Structure

```
tsa-dashboard/
  api/
    tsa.js          ← Vercel serverless function (proxies gov API, handles CORS)
  public/
    index.html
    style.css
    airports.js     ← Static airport metadata, names, tips, fallback hourly data
    app.js          ← All frontend logic
  vercel.json       ← Routing + headers config
  README.md
```

---

## Deploy

**First time:**
```bash
cd tsa-dashboard
git init
git add .
git commit -m "Initial deploy"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/tsa-dashboard.git
git push -u origin main
```

**Every update:**
```bash
git add .
git commit -m "your message"
git push
```

Vercel auto-deploys on every push to `main`. No environment variables needed.

---

## How the live data works

1. App loads → cards render with a spinner
2. Frontend calls `/api/tsa?code=ORD` (one call per airport, in parallel)
3. Vercel serverless function calls the free government API:
   `apps.tsa.dhs.gov/MyTSAWebService/GetTSOWaitTimes.ashx?ap=ORD&output=json`
4. The function parses crowd-sourced reports, averages recent ones (last 90 min),
   and returns a clean `rightnow` wait time in minutes
5. Cards update in-place — no full page refresh
6. Results cached 5 minutes client-side; auto-refresh every 10 minutes

**Data quality note:**  
The government API is crowd-sourced — travelers self-report via the MyTSA app.
Some airports have rich data; others have sparse or no recent reports.
When data is unavailable, the app shows `–` and the detail panel uses
historical hourly patterns instead. This is expected behavior, not a bug.

**CUN (Cancún) and international airports:**  
These skip the API call entirely and show a disclaimer with historical estimates.

---

## Adding more airports

Open `public/airports.js` and add a new entry to `AIRPORT_DB`.
The `fallbackHourly` array is 24 elements (hours 0–23) of typical wait times in minutes,
shown when live data isn't available.
