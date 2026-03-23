// app.js — GateReady core logic

// ─── State ────────────────────────────────────────────────────────────────────
const STORAGE_KEY = 'gateready_airports_v1';

function loadUserAirports() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const codes = JSON.parse(saved);
      if (Array.isArray(codes) && codes.length > 0) return codes;
    }
  } catch (_) {}
  return [...DEFAULT_AIRPORTS];
}

function saveUserAirports(codes) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(codes)); } catch (_) {}
}

let userAirportCodes = loadUserAirports();

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getBadgeClass(status) {
  return { green: 'badge-green', yellow: 'badge-yellow', red: 'badge-red', purple: 'badge-purple' }[status] || 'badge-yellow';
}

function getCardAccentClass(status) {
  return { yellow: 'card-warn', red: 'card-danger', purple: 'card-intl' }[status] || '';
}

function getCpClass(wait) {
  if (wait <= 15) return 'cp-green';
  if (wait <= 35) return 'cp-yellow';
  return 'cp-red';
}

function getRingColor(status) {
  return { green: '#22c55e', yellow: '#f5a623', red: '#e8445a', purple: '#8b5cf6' }[status] || '#f5a623';
}

function getStatusLabel(status) {
  return { green: 'MOVING FAST', yellow: 'MODERATE', red: 'LONG DELAYS', purple: 'INTL ESTIMATE' }[status] || 'MODERATE';
}

function getStatusDesc(a) {
  if (a.status === 'purple') return `TSA data unavailable for international airports. Estimated wait based on traveler reports. Allow 3 hours before departure.`;
  if (a.status === 'green') return `Lines are moving quickly. A comfortable wait — standard buffer is fine.`;
  if (a.status === 'yellow') return `Moderate lines. Give yourself a normal buffer. PreCheck lanes are moving noticeably faster.`;
  return `Significant delays active. Arrive at least 90 min early for domestic, 2 hours for international.`;
}

function getWaitDisplay(a) {
  if (a.status === 'purple') return '~';
  if (a.wait === null) return '?';
  return a.wait;
}

function formatTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// ─── Render List ──────────────────────────────────────────────────────────────
function renderList() {
  const list = document.getElementById('airportList');

  const sorted = [...userAirportCodes]
    .map(code => AIRPORT_DB[code])
    .filter(Boolean)
    .sort((a, b) => a.code.localeCompare(b.code));

  if (sorted.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">✈️</div>
        <div class="empty-text">No airports added yet.<br>Tap <strong>Add Airport</strong> to get started.</div>
      </div>`;
    return;
  }

  list.innerHTML = sorted.map((a, i) => `
    <div
      class="airport-card ${getCardAccentClass(a.status)}"
      role="listitem"
      tabindex="0"
      aria-label="${a.code} — ${a.name} — ${a.wait !== null ? a.wait + ' minute wait' : 'estimated wait'}"
      style="animation-delay: ${i * 0.05}s"
      onclick="openDetail('${a.code}')"
      onkeydown="if(event.key==='Enter'||event.key===' ')openDetail('${a.code}')"
    >
      <div class="card-left">
        <div class="airport-code">${a.code}</div>
        <div class="airport-name">${a.name}</div>
      </div>
      <div class="card-right">
        <div class="wait-badge ${getBadgeClass(a.status)}">
          <span class="badge-dot"></span>
          <span>${a.wait !== null ? a.wait + ' min' : 'Estimated'}</span>
        </div>
        <svg class="chevron" width="7" height="12" viewBox="0 0 7 12" fill="none">
          <path d="M1 1l5 5-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>
    </div>
  `).join('');

  document.getElementById('updatedRow').textContent = `Last updated ${formatTime()}`;
}

// ─── Detail Panel ─────────────────────────────────────────────────────────────
function openDetail(code) {
  const a = AIRPORT_DB[code];
  if (!a) return;

  const ringColor = getRingColor(a.status);
  const r = 40;
  const circ = 2 * Math.PI * r; // ~251.3
  const maxWait = 60;
  const pct = a.wait !== null ? Math.min(a.wait / maxWait, 1) : 0.35;
  const filled = circ * pct;
  const nowHour = new Date().getHours();
  const hourlyMax = Math.max(...a.hourly);

  const hourlyHTML = a.hourly.map((v, i) => {
    const labels = { 0: '12a', 6: '6a', 12: '12p', 18: '6p' };
    const barPct = Math.max(4, Math.round((v / hourlyMax) * 100));
    const barColor = v <= 15 ? '#22c55e' : v <= 35 ? '#f5a623' : '#e8445a';
    const isNow = i === nowHour;
    return `
      <div class="hour-col${isNow ? ' hour-now' : ''}">
        <div class="hour-bar" style="height:${barPct}%;background:${isNow ? 'var(--accent)' : barColor};opacity:${isNow ? 1 : 0.55};" title="${v} min"></div>
        <div class="hour-lbl">${labels[i] || ''}</div>
      </div>`;
  }).join('');

  document.getElementById('detailContent').innerHTML = `
    <div class="d-header">
      <div class="d-title-block">
        <div class="d-code" style="color:${ringColor}">${a.code}</div>
        <div class="d-name">${a.name}</div>
        <div class="d-city">${a.city}</div>
      </div>
      <button class="close-btn" onclick="closeDetail()" aria-label="Close detail">✕</button>
    </div>

    <div class="d-wait-hero">
      <div class="wait-ring">
        <svg width="92" height="92" viewBox="0 0 92 92">
          <circle cx="46" cy="46" r="${r}" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="7"/>
          <circle cx="46" cy="46" r="${r}" fill="none" stroke="${ringColor}" stroke-width="7"
            stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${(circ - filled).toFixed(1)}"
            stroke-linecap="round" style="transition:stroke-dashoffset 0.8s cubic-bezier(.4,0,.2,1)"/>
        </svg>
        <div class="ring-label">
          <span class="ring-num">${getWaitDisplay(a)}</span>
          <span class="ring-unit">min</span>
        </div>
      </div>
      <div class="d-wait-meta">
        <div class="d-status-pill status-${a.status}">${getStatusLabel(a.status)}</div>
        <div class="d-status-desc">${getStatusDesc(a)}</div>
      </div>
    </div>

    ${a.status === 'purple' ? `
    <div class="d-section">
      <div class="intl-notice">
        <span class="intl-icon">🌍</span>
        <span>International airport — TSA data unavailable. Estimates from traveler reports only. Mexican regulations require passengers to be at the gate 3 hours before departure.</span>
      </div>
    </div>` : ''}

    <div class="d-section">
      <div class="d-section-title">Checkpoints</div>
      <div class="cp-list">
        ${a.checkpoints.map(cp => `
          <div class="cp-item">
            <div class="cp-info">
              <div class="cp-name">${cp.name}</div>
              <div class="cp-lanes">${cp.lanes}</div>
            </div>
            <div class="cp-wait ${getCpClass(cp.wait)}">${cp.wait} min</div>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="d-section">
      <div class="d-section-title">Typical Busyness by Hour</div>
      <div class="hourly-wrap">${hourlyHTML}</div>
    </div>

    <div class="d-section">
      <div class="d-section-title">Quick Info</div>
      <div class="info-grid">
        <div class="info-tile"><div class="info-lbl">Best Time</div><div class="info-val">${a.bestTime}</div></div>
        <div class="info-tile"><div class="info-lbl">Worst Time</div><div class="info-val">${a.worstTime}</div></div>
        <div class="info-tile"><div class="info-lbl">TSA PreCheck</div><div class="info-val ${a.precheck ? 'val-green' : 'val-red'}">${a.precheck ? '✓ Available' : '✗ None'}</div></div>
        <div class="info-tile"><div class="info-lbl">CLEAR</div><div class="info-val ${a.clear ? 'val-green' : 'val-red'}">${a.clear ? '✓ Available' : '✗ None'}</div></div>
      </div>
    </div>

    <div class="d-section">
      <div class="d-section-title">Tips</div>
      <div class="tip-list">
        <div class="tip-item"><span class="tip-icon">💡</span><span>${a.tip}</span></div>
        ${a.precheck ? `<div class="tip-item"><span class="tip-icon">⚡</span><span>TSA PreCheck lanes are typically 60–80% faster than standard at this airport.</span></div>` : ''}
        <div class="tip-item"><span class="tip-icon">🔁</span><span>Recheck live wait times 90 minutes before heading to the airport.</span></div>
      </div>
    </div>

    <div class="d-section d-remove-section">
      <button class="remove-btn" onclick="removeAirport('${a.code}')">
        Remove ${a.code} from my list
      </button>
    </div>

    <div style="height:32px"></div>
  `;

  document.getElementById('detailOverlay').classList.add('open');
  document.getElementById('detailPanel').classList.add('open');
  document.getElementById('detailPanel').scrollTop = 0;
  document.getElementById('detailPanel').setAttribute('aria-label', `${a.code} detail`);
}

function closeDetail() {
  document.getElementById('detailOverlay').classList.remove('open');
  document.getElementById('detailPanel').classList.remove('open');
}

// ─── Add Airport Modal ────────────────────────────────────────────────────────
function openAddModal() {
  const overlay = document.getElementById('addModalOverlay');
  const modal = document.getElementById('addModal');
  const input = document.getElementById('airportInput');
  clearModalError();
  input.value = '';
  renderSuggestions();
  overlay.classList.add('open');
  modal.classList.add('open');
  setTimeout(() => input.focus(), 300);
}

function closeAddModal() {
  document.getElementById('addModalOverlay').classList.remove('open');
  document.getElementById('addModal').classList.remove('open');
}

function renderSuggestions() {
  const grid = document.getElementById('suggestionGrid');
  const available = POPULAR_SUGGESTIONS.filter(code => !userAirportCodes.includes(code));
  if (available.length === 0) {
    document.getElementById('suggestionSection').style.display = 'none';
    return;
  }
  document.getElementById('suggestionSection').style.display = '';
  grid.innerHTML = available.map(code => {
    const a = AIRPORT_DB[code];
    return `
      <button class="suggestion-chip" onclick="quickAdd('${code}')" title="${a ? a.name : code}">
        ${code}
      </button>`;
  }).join('');
}

function quickAdd(code) {
  if (!userAirportCodes.includes(code)) {
    userAirportCodes.push(code);
    saveUserAirports(userAirportCodes);
    renderList();
  }
  closeAddModal();
}

function confirmAdd() {
  const input = document.getElementById('airportInput');
  const raw = input.value.trim().toUpperCase();
  clearModalError();

  if (!raw) { showModalError('Please enter an airport code.'); return; }
  if (!/^[A-Z]{3}$/.test(raw)) { showModalError('Airport codes are exactly 3 letters (e.g. LAX).'); return; }
  if (!AIRPORT_DB[raw]) { showModalError(`"${raw}" isn't in our database yet. Try another code.`); return; }
  if (userAirportCodes.includes(raw)) { showModalError(`${raw} is already in your list.`); return; }

  userAirportCodes.push(raw);
  saveUserAirports(userAirportCodes);
  renderList();
  closeAddModal();
}

function removeAirport(code) {
  userAirportCodes = userAirportCodes.filter(c => c !== code);
  saveUserAirports(userAirportCodes);
  closeDetail();
  renderList();
}

function showModalError(msg) {
  const el = document.getElementById('modalError');
  el.textContent = msg;
  el.classList.add('visible');
}

function clearModalError() {
  const el = document.getElementById('modalError');
  el.textContent = '';
  el.classList.remove('visible');
}

// ─── Refresh ──────────────────────────────────────────────────────────────────
function refreshData() {
  const btn = document.getElementById('refreshBtn');
  btn.classList.add('spinning');
  setTimeout(() => {
    btn.classList.remove('spinning');
    renderList();
  }, 900);
}

// ─── Event Wiring ─────────────────────────────────────────────────────────────
document.getElementById('addAirportBtn').addEventListener('click', openAddModal);
document.getElementById('refreshBtn').addEventListener('click', refreshData);
document.getElementById('closeModalBtn').addEventListener('click', closeAddModal);
document.getElementById('confirmAddBtn').addEventListener('click', confirmAdd);
document.getElementById('detailOverlay').addEventListener('click', closeDetail);

document.getElementById('addModalOverlay').addEventListener('click', function (e) {
  if (e.target === this) closeAddModal();
});

document.getElementById('airportInput').addEventListener('keydown', function (e) {
  if (e.key === 'Enter') confirmAdd();
  clearModalError();
});

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') {
    closeDetail();
    closeAddModal();
  }
});

// ─── Init ─────────────────────────────────────────────────────────────────────
renderList();
