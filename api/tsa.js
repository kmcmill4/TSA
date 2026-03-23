// api/tsa.js — Vercel serverless function
// Uses the FREE US government MyTSA API — no key, no account, no cost.
// Called by the frontend as: GET /api/tsa?code=ORD
//
// Data source: apps.tsa.dhs.gov/MyTSAWebService/GetTSOWaitTimes.ashx
// This is the same data that powers the official MyTSA app.
// It returns crowd-sourced wait time reports from travelers at the airport.
// Data quality varies by airport — sparse/no-data airports fall back
// to historical estimates in the frontend gracefully.
//
// Encoding note:
//   "CurrentWaitTime" is a 10-minute bucket multiplier:
//   0 = no wait, 1 = 1–10 min, 2 = 11–20 min, 3 = 21–30 min, etc.
//   We convert to midpoint minutes: 0→0, 1→5, 2→15, 3→25 ...

const CACHE = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { code } = req.query;

  if (!code || !/^[A-Z]{3}$/i.test(code)) {
    return res.status(400).json({ error: 'Invalid airport code' });
  }

  const upperCode = code.toUpperCase();

  // International airports are not in the TSA system — skip gracefully
  const INTL_ONLY = ['CUN', 'MEX', 'NRT', 'LHR', 'CDG', 'FRA', 'DXB', 'SYD'];
  if (INTL_ONLY.includes(upperCode)) {
    return res.status(200).json({ code: upperCode, international: true, rightnow: null, fetchedAt: Date.now() });
  }

  // Serve from cache if fresh
  const cached = CACHE.get(upperCode);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    res.setHeader('X-Cache', 'HIT');
    return res.status(200).json(cached.data);
  }

  const url = `https://apps.tsa.dhs.gov/MyTSAWebService/GetTSOWaitTimes.ashx?ap=${upperCode}&output=json`;

  try {
    const response = await fetch(url, {
      headers: {
        'Accept': 'application/json, text/plain, */*',
        'User-Agent': 'GateReady/1.0 (airport wait time dashboard)',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      console.error(`TSA gov API HTTP ${response.status} for ${upperCode}`);
      return res.status(200).json(emptyResult(upperCode, 'upstream_error'));
    }

    const text = await response.text();

    // Handle empty / null / invalid responses
    if (!text || ['', '[]', 'null', 'undefined'].includes(text.trim())) {
      return res.status(200).json(emptyResult(upperCode, 'no_data'));
    }

    let raw;
    try {
      raw = JSON.parse(text);
    } catch {
      console.error(`Parse error for ${upperCode}:`, text.slice(0, 200));
      return res.status(200).json(emptyResult(upperCode, 'parse_error'));
    }

    const data = normalize(raw, upperCode);

    // Cache the result
    CACHE.set(upperCode, { ts: Date.now(), data });

    res.setHeader('X-Cache', 'MISS');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=60');
    return res.status(200).json(data);

  } catch (err) {
    console.error(`Fetch failed for ${upperCode}:`, err.message);
    // Always return 200 with null data — the frontend handles fallback
    return res.status(200).json(emptyResult(upperCode, 'fetch_error'));
  }
}

// ─── Normalize raw API response ───────────────────────────────────────────────
function normalize(raw, code) {
  // The API returns an array of report objects, sometimes nested
  const reports = Array.isArray(raw)
    ? raw
    : (raw.WaitTimes || raw.waittimes || raw.waitTimes || []);

  if (!reports || reports.length === 0) {
    return emptyResult(code, 'no_reports');
  }

  const now = Date.now();
  const cutoff = now - (90 * 60 * 1000); // only use reports from last 90 minutes

  const parsed = reports.map(r => {
    const bucket = parseInt(
      r.CurrentWaitTime ?? r.currentWaitTime ?? r.currentwaittime ?? r.WaitTime ?? 0, 10
    );
    const waitMinutes = bucketToMinutes(isNaN(bucket) ? 0 : bucket);

    // Timestamp is typically "12/31/2024 14:30:00" US format
    const tsRaw = r.LastUpdated ?? r.lastUpdated ?? r.lastupdated ?? r.Timestamp ?? '';
    const ts = tsRaw ? new Date(tsRaw).getTime() : now;

    const checkpoint = r.Checkpoint ?? r.checkpoint ?? r.CheckpointName ?? 'Main';

    return { waitMinutes, ts, checkpoint };
  });

  // Filter to recent reports only
  const recent = parsed.filter(r => !isNaN(r.ts) && r.ts >= cutoff);

  if (recent.length === 0) {
    return emptyResult(code, 'stale_data');
  }

  // Average across all recent reports
  const avg = Math.round(
    recent.reduce((sum, r) => sum + r.waitMinutes, 0) / recent.length
  );

  // Highest single checkpoint value (for context)
  const max = Math.max(...recent.map(r => r.waitMinutes));

  // Most recent report per unique checkpoint
  const byCheckpoint = new Map();
  recent.forEach(r => {
    const key = r.checkpoint || 'Main';
    if (!byCheckpoint.has(key) || r.ts > byCheckpoint.get(key).ts) {
      byCheckpoint.set(key, r);
    }
  });

  const checkpointStatus = Array.from(byCheckpoint.entries()).map(([name, r]) => ({
    name,
    waitMinutes: r.waitMinutes,
    status: r.waitMinutes === 0 ? 'No wait reported' : `~${r.waitMinutes} min`,
  }));

  return {
    code,
    rightnow: avg,
    bestWait: avg,
    userReported: max !== avg ? max : null,
    precheck: true,       // gov API doesn't return this; default true
    hourly: null,         // gov API has no hourly breakdown; frontend uses fallback
    alerts: null,         // gov API has no FAA alerts
    checkpointStatus,
    reportCount: recent.length,
    dataSource: 'gov',
    fetchedAt: Date.now(),
  };
}

// Convert government 10-min bucket encoding to midpoint minutes
// 0 → 0 min (no wait), 1 → 5 min, 2 → 15 min, 3 → 25 min, ...
function bucketToMinutes(bucket) {
  if (bucket === 0) return 0;
  return (bucket - 1) * 10 + 5;
}

function emptyResult(code, reason) {
  return {
    code,
    rightnow: null,
    bestWait: null,
    userReported: null,
    precheck: true,
    hourly: null,
    alerts: null,
    checkpointStatus: null,
    reportCount: 0,
    dataSource: 'gov',
    noDataReason: reason,
    fetchedAt: Date.now(),
  };
}
