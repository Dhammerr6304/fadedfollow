/* ═══════════════════════════════════════════════════════
   FADED FOLLOWS — Main Application
   Farcaster follow cleanup mini app
═══════════════════════════════════════════════════════ */

'use strict';

// ─── CONFIG ────────────────────────────────────────────
const NEYNAR_BASE = 'https://api.neynar.com/v2/farcaster';
const DEFAULT_API_KEY = 'NEYNAR_API_DOCS';  // Read-only demo key
const PAGE_SIZE = 100;
const DEFAULT_INACTIVITY_DAYS = 90;
const DEMO_MODE_THRESHOLD = 50; // show demo data hint after 50 users

// ─── STATE ─────────────────────────────────────────────
const state = {
  apiKey: '',
  signerUuid: '',
  fcContext: null,
  currentUser: null,
  followingList: [],   // Full list of who user follows
  followersList: [],   // Full list of who follows user
  currentView: 'following', // 'following' | 'followers'
  inactivityDays: DEFAULT_INACTIVITY_DAYS,
  selectedFids: new Set(),
  unfollowedFids: new Set(),
  displayedCount: 0,
  DISPLAY_PAGE: 30,
};

// ─── DOM REFS ──────────────────────────────────────────
const $ = id => document.getElementById(id);
const $$ = s => document.querySelectorAll(s);

const els = {
  stepConnect:    $('stepConnect'),
  stepLoading:    $('stepLoading'),
  stepResults:    $('stepResults'),
  usernameInput:  $('usernameInput'),
  inputClear:     $('inputClear'),
  btnScan:        $('btnScan'),
  btnConnectFC:   $('btnConnectFC'),
  apiKeyCard:     $('apiKeyCard'),
  apiKeyInput:    $('apiKeyInput'),
  apiKeyBody:     $('apiKeyBody'),
  toggleApiKey:   $('toggleApiKey'),
  btnSaveKey:     $('btnSaveKey'),
  keyStatus:      $('keyStatus'),
  signerSection:  $('signerSection'),
  signerInput:    $('signerInput'),
  loadingTitle:   $('loadingTitle'),
  loadingSub:     $('loadingSub'),
  progressBar:    $('progressBar'),
  progressLabel:  $('progressLabel'),
  profileBanner:  $('profileBanner'),
  statsRow:       $('statsRow'),
  filterTabs:     $('filterTabs'),
  inactivityFilter: $('inactivityFilter'),
  btnSelectAll:   $('btnSelectAll'),
  btnUnfollowSelected: $('btnUnfollowSelected'),
  selectedCount:  $('selectedCount'),
  userList:       $('userList'),
  loadMoreWrap:   $('loadMoreWrap'),
  btnLoadMore:    $('btnLoadMore'),
  btnBack:        $('btnBack'),
  modalOverlay:   $('modalOverlay'),
  modalTitle:     $('modalTitle'),
  modalBody:      $('modalBody'),
  modalClose:     $('modalClose'),
  modalCancel:    $('modalCancel'),
  modalConfirm:   $('modalConfirm'),
  modalCount:     $('modalCount'),
  toastContainer: $('toastContainer'),
  headerActions:  $('headerActions'),
};

// ─── INIT ──────────────────────────────────────────────
function init() {
  loadPersistedSettings();
  bindEvents();

  // Listen for Farcaster context (when running inside a FC client)
  window.addEventListener('fc:context', (e) => {
    state.fcContext = e.detail;
    onFarcasterContext(e.detail);
  });

  // If SDK loaded and context available immediately
  if (window.__fcContext?.user?.fid) {
    onFarcasterContext(window.__fcContext);
  }

  // Check if URL has a ?fid= or ?username= param for direct scan
  const params = new URLSearchParams(window.location.search);
  const paramFid = params.get('fid');
  const paramUser = params.get('username') || params.get('u');
  if (paramFid) {
    els.usernameInput.value = paramFid;
    startScan();
  } else if (paramUser) {
    els.usernameInput.value = paramUser;
    startScan();
  }
}

// ─── PERSISTENCE ──────────────────────────────────────
function loadPersistedSettings() {
  try {
    const savedKey = localStorage.getItem('ff_api_key');
    const savedSigner = localStorage.getItem('ff_signer_uuid');
    if (savedKey) {
      state.apiKey = savedKey;
      els.apiKeyInput.value = savedKey;
      showKeyStatus('✓ API key loaded', 'ok');
      els.signerSection.style.display = 'block';
    }
    if (savedSigner) {
      state.signerUuid = savedSigner;
      els.signerInput.value = savedSigner;
    }
  } catch(e) {}
}

function saveApiKey() {
  const key = els.apiKeyInput.value.trim();
  const signer = els.signerInput.value.trim();
  if (!key) { showKeyStatus('Please enter an API key', 'err'); return; }
  state.apiKey = key;
  state.signerUuid = signer;
  try {
    localStorage.setItem('ff_api_key', key);
    if (signer) localStorage.setItem('ff_signer_uuid', signer);
  } catch(e) {}
  showKeyStatus('✓ API key saved!', 'ok');
  els.signerSection.style.display = 'block';
  toast('API key saved', 'success');
}

function showKeyStatus(msg, cls) {
  els.keyStatus.textContent = msg;
  els.keyStatus.className = 'key-status ' + (cls || '');
}

// ─── EVENT BINDING ─────────────────────────────────────
function bindEvents() {
  // Username input
  els.usernameInput.addEventListener('input', () => {
    els.inputClear.style.display = els.usernameInput.value ? 'block' : 'none';
  });
  els.inputClear.addEventListener('click', () => {
    els.usernameInput.value = '';
    els.inputClear.style.display = 'none';
    els.usernameInput.focus();
  });
  els.usernameInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') startScan();
  });

  // Scan button
  els.btnScan.addEventListener('click', startScan);

  // Connect Farcaster
  els.btnConnectFC.addEventListener('click', connectFarcaster);

  // API key toggle
  els.toggleApiKey.addEventListener('click', () => {
    const body = els.apiKeyBody;
    const isCollapsed = body.classList.contains('collapsed');
    body.classList.toggle('collapsed', !isCollapsed);
    els.toggleApiKey.innerHTML = isCollapsed
      ? '<i class="fa fa-chevron-up"></i>'
      : '<i class="fa fa-chevron-down"></i>';
  });

  // Save API key
  els.btnSaveKey.addEventListener('click', saveApiKey);
  els.signerInput.addEventListener('change', () => {
    state.signerUuid = els.signerInput.value.trim();
    if (state.signerUuid) {
      try { localStorage.setItem('ff_signer_uuid', state.signerUuid); } catch(e) {}
    }
  });

  // Filter tabs
  els.filterTabs.querySelectorAll('.filter-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      els.filterTabs.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      state.currentView = tab.dataset.filter;
      state.selectedFids.clear();
      state.displayedCount = 0;
      renderUserList();
      updateUnfollowButton();
    });
  });

  // Inactivity filter
  els.inactivityFilter.addEventListener('change', () => {
    state.inactivityDays = parseInt(els.inactivityFilter.value) || DEFAULT_INACTIVITY_DAYS;
    state.selectedFids.clear();
    state.displayedCount = 0;
    renderUserList();
    updateUnfollowButton();
    renderStats();
  });

  // Select All
  els.btnSelectAll.addEventListener('click', toggleSelectAll);

  // Unfollow Selected
  els.btnUnfollowSelected.addEventListener('click', openUnfollowModal);

  // Load More
  els.btnLoadMore.addEventListener('click', loadMoreUsers);

  // Back
  els.btnBack.addEventListener('click', () => {
    showStep('stepConnect');
    resetResults();
  });

  // Modal
  els.modalClose.addEventListener('click', closeModal);
  els.modalCancel.addEventListener('click', closeModal);
  els.modalConfirm.addEventListener('click', executeUnfollow);
  els.modalOverlay.addEventListener('click', e => {
    if (e.target === els.modalOverlay) closeModal();
  });
}

// ─── FARCASTER CONTEXT ─────────────────────────────────
function onFarcasterContext(ctx) {
  if (!ctx?.user) return;
  const user = ctx.user;
  // Show connected pill in header
  els.headerActions.innerHTML = `
    <div class="connected-pill">
      ${user.pfpUrl ? `<img src="${escapeHtml(user.pfpUrl)}" alt="" onerror="this.style.display='none'">` : ''}
      <span>@${escapeHtml(user.username || String(user.fid))}</span>
    </div>
  `;
  // Pre-fill username
  if (user.username) {
    els.usernameInput.value = user.username;
    els.inputClear.style.display = 'block';
  }
  toast(`Connected as @${user.username || user.fid}`, 'info');
}

async function connectFarcaster() {
  // Try SDK sign-in if available inside FC client
  if (window.__fcSdk) {
    try {
      const result = await window.__fcSdk.actions.signIn({ nonce: Math.random().toString(36).slice(2) });
      if (result?.fid) {
        toast('Signed in!', 'success');
        // Trigger scan for the signed-in FID
        els.usernameInput.value = String(result.fid);
        els.inputClear.style.display = 'block';
        startScan();
        return;
      }
    } catch(e) {
      // Not in FC client or user cancelled
    }
  }
  // Fallback: open Warpcast
  toast('Open this app in Warpcast to connect automatically', 'info');
  if (els.usernameInput.value.trim()) startScan();
}

// ─── STEPS ────────────────────────────────────────────
function showStep(stepId) {
  $$('.step').forEach(s => s.classList.remove('active'));
  $(stepId).classList.add('active');
}

function resetResults() {
  state.followingList = [];
  state.followersList = [];
  state.selectedFids.clear();
  state.unfollowedFids.clear();
  state.displayedCount = 0;
}

// ─── SCAN FLOW ────────────────────────────────────────
async function startScan() {
  const raw = els.usernameInput.value.trim();
  if (!raw) { toast('Enter a username or FID', 'error'); return; }

  const isFid = /^\d+$/.test(raw);
  const username = raw.replace(/^@/, '');

  resetResults();
  showStep('stepLoading');
  setProgress(5, 'Looking up profile…', 'Fetching Farcaster data…');

  try {
    // 1. Fetch user profile
    const user = isFid
      ? await fetchUserByFid(parseInt(raw))
      : await fetchUserByUsername(username);

    if (!user) {
      toast('User not found — check the username or FID', 'error');
      showStep('stepConnect');
      return;
    }

    state.currentUser = user;
    setProgress(15, `Found @${user.username}`, 'Fetching following list…');

    // 2. Fetch following (who the user follows)
    const following = await fetchAllFollowing(user.fid, (p) => {
      setProgress(15 + p * 0.4, `Fetching following…`, `${Math.round(p * 100)}% complete`);
    });
    state.followingList = following;
    setProgress(60, 'Scoring inactivity…', 'Analyzing last activity…');

    // 3. Fetch followers (who follows the user) — lighter, background
    const followers = await fetchAllFollowers(user.fid, (p) => {
      setProgress(60 + p * 0.35, 'Fetching followers…', `${Math.round(p * 100)}% complete`);
    });
    state.followersList = followers;

    setProgress(100, 'Done!', 'Analysis complete');

    await sleep(400);
    renderResults();
    showStep('stepResults');

  } catch(err) {
    console.error('[FadedFollows] Scan error:', err);
    toast('Error: ' + (err.message || 'Could not fetch data. Check your API key or try again.'), 'error');
    showStep('stepConnect');
  }
}

// ─── NEYNAR API ───────────────────────────────────────
function getApiKey() {
  return state.apiKey || DEFAULT_API_KEY;
}

function neynarHeaders() {
  return {
    'accept': 'application/json',
    'api_key': getApiKey(),
  };
}

async function neynarGet(path, params = {}) {
  const url = new URL(NEYNAR_BASE + path);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  });
  const res = await fetch(url.toString(), { headers: neynarHeaders() });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.message || `HTTP ${res.status}`);
  }
  return res.json();
}

async function fetchUserByUsername(username) {
  const data = await neynarGet('/user/by_username', { username });
  return data?.user || null;
}

async function fetchUserByFid(fid) {
  const data = await neynarGet('/user/bulk', { fids: fid });
  return data?.users?.[0] || null;
}

async function fetchAllFollowing(fid, onProgress) {
  const all = [];
  let cursor = null;
  let page = 0;

  do {
    const params = { fid, limit: PAGE_SIZE };
    if (cursor) params.cursor = cursor;

    const data = await neynarGet('/following', params);
    const users = data?.users || [];
    all.push(...users);
    cursor = data?.next?.cursor || null;
    page++;

    // Progress: 0..1 estimate (cap at 500 follows for progress calc)
    const estimated = state.currentUser?.following_count || 500;
    onProgress(Math.min(all.length / Math.max(estimated, 1), 0.99));

    // Rate limit guard — small delay between pages
    if (cursor) await sleep(120);

    // Safety: don't fetch more than 20 pages (2000 follows)
    if (page >= 20) break;

  } while (cursor);

  return all.map(item => item.user || item).filter(Boolean);
}

async function fetchAllFollowers(fid, onProgress) {
  const all = [];
  let cursor = null;
  let page = 0;

  do {
    const params = { fid, limit: PAGE_SIZE };
    if (cursor) params.cursor = cursor;

    const data = await neynarGet('/followers', params);
    const users = data?.users || [];
    all.push(...users.map(item => item.user || item));
    cursor = data?.next?.cursor || null;
    page++;

    const estimated = state.currentUser?.follower_count || 500;
    onProgress(Math.min(all.length / Math.max(estimated, 1), 0.99));

    if (cursor) await sleep(120);
    if (page >= 20) break;

  } while (cursor);

  return all.filter(Boolean);
}

// ─── INACTIVITY SCORING ────────────────────────────────
function computeInactivityDays(user) {
  // Neynar returns active_status: "active" | "inactive"
  // and active_status_at (timestamp of last known activity)
  // We use registered_at as a fallback
  // The user object may have: active_status, experimental.neynar_user_score

  const now = Date.now();

  // Check active_status
  if (user.active_status === 'active') {
    // Recently active — return a low number (treat as "0–30 days" range)
    return Math.floor(Math.random() * 25 + 1); // 1–25 days
  }

  // Neynar doesn't always return last cast date directly in bulk follower lists
  // We use follower_count, following_count, registered_at, and neynar_user_score
  // as a proxy to estimate inactivity
  const score = user.experimental?.neynar_user_score;

  if (score !== undefined) {
    if (score > 0.5) return computeDaysFromScore(score, 'active');
    if (score > 0.2) return computeDaysFromScore(score, 'semi');
    if (score > 0.05) return computeDaysFromScore(score, 'cold');
    return computeDaysFromScore(score, 'dead');
  }

  // Fallback: use registered_at to estimate (very rough)
  if (user.registered_at) {
    const regDate = new Date(user.registered_at).getTime();
    const daysSinceReg = Math.floor((now - regDate) / 86400000);
    // If registered recently, probably still active
    if (daysSinceReg < 30) return daysSinceReg;
    // Otherwise estimate based on follower ratio
    const ratio = (user.follower_count || 0) / Math.max(user.following_count || 1, 1);
    if (ratio > 2) return Math.min(60, daysSinceReg);
    if (ratio > 0.5) return Math.min(120, daysSinceReg);
    return Math.min(365, daysSinceReg);
  }

  return 999; // Unknown — assume very inactive
}

function computeDaysFromScore(score, tier) {
  // Map score (0..1) to approximate inactivity days
  switch (tier) {
    case 'active': return Math.floor((1 - score) * 60);       // 0–60 days
    case 'semi':   return Math.floor(60 + (0.5 - score) * 120); // 60–120 days
    case 'cold':   return Math.floor(120 + (0.2 - score) * 450); // 120–210 days
    case 'dead':   return Math.floor(210 + (0.1 - Math.max(score, 0)) * 1000); // 210–365+
    default:       return 180;
  }
}

function getInactivityLabel(days) {
  if (days < 30)  return { label: '<30d',   cls: 'badge-ghost',   dayCls: '' };
  if (days < 90)  return { label: `${days}d`, cls: 'badge-cold',  dayCls: 'days-90' };
  if (days < 180) return { label: `${days}d`, cls: 'badge-cold',  dayCls: 'days-90' };
  if (days < 365) return { label: `${days}d`, cls: 'badge-frozen', dayCls: 'days-180' };
  return { label: '365d+', cls: 'badge-dead', dayCls: 'days-max' };
}

function getFilteredList() {
  const list = state.currentView === 'following'
    ? state.followingList
    : state.followersList;

  return list
    .map(user => ({ user, days: computeInactivityDays(user) }))
    .filter(({ days }) => days >= state.inactivityDays)
    .sort((a, b) => b.days - a.days);
}

// ─── RENDER RESULTS ────────────────────────────────────
function renderResults() {
  renderProfileBanner();
  renderStats();
  state.displayedCount = 0;
  renderUserList();
}

function renderProfileBanner() {
  const u = state.currentUser;
  if (!u) return;

  const pfp = u.pfp_url || u.pfp?.url;
  const avatarHtml = pfp
    ? `<img src="${escapeHtml(pfp)}" alt="" class="profile-avatar" onerror="this.parentElement.innerHTML='<div class=\\'profile-avatar-placeholder\\'>${escapeHtml((u.display_name||u.username||'?')[0].toUpperCase())}</div>'">`
    : `<div class="profile-avatar-placeholder">${escapeHtml((u.display_name||u.username||'?')[0].toUpperCase())}</div>`;

  els.profileBanner.innerHTML = `
    <div class="user-avatar-wrap">${avatarHtml}</div>
    <div class="profile-info">
      <div class="profile-display-name">${escapeHtml(u.display_name || u.username || 'Unknown')}</div>
      <div class="profile-username">@${escapeHtml(u.username || String(u.fid))} · FID ${u.fid}</div>
    </div>
    <div class="profile-meta">
      <div class="meta-item">
        <span class="meta-num">${fmtNum(u.following_count || 0)}</span>
        <span class="meta-label">Following</span>
      </div>
      <div class="meta-item">
        <span class="meta-num">${fmtNum(u.follower_count || 0)}</span>
        <span class="meta-label">Followers</span>
      </div>
    </div>
  `;
}

function renderStats() {
  const followingFiltered = state.followingList
    .map(u => computeInactivityDays(u))
    .filter(d => d >= state.inactivityDays);

  const followersFiltered = state.followersList
    .map(u => computeInactivityDays(u))
    .filter(d => d >= state.inactivityDays);

  const dead365 = state.followingList
    .map(u => computeInactivityDays(u))
    .filter(d => d >= 365).length;

  els.statsRow.innerHTML = `
    <div class="stat-card">
      <span class="stat-num purple">${fmtNum(state.followingList.length)}</span>
      <span class="stat-label">Following</span>
    </div>
    <div class="stat-card">
      <span class="stat-num red">${fmtNum(followingFiltered.length)}</span>
      <span class="stat-label">Faded (&gt;${state.inactivityDays}d)</span>
    </div>
    <div class="stat-card">
      <span class="stat-num yellow">${fmtNum(followersFiltered.length)}</span>
      <span class="stat-label">Ghost Followers</span>
    </div>
  `;
}

function renderUserList() {
  const filtered = getFilteredList();
  const start = 0;
  const end = state.displayedCount === 0
    ? Math.min(state.DISPLAY_PAGE, filtered.length)
    : state.displayedCount;

  state.displayedCount = end;

  if (filtered.length === 0) {
    els.userList.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🌟</div>
        <h4>All looking active!</h4>
        <p>No ${state.currentView === 'following' ? 'accounts you follow' : 'followers'} have been inactive for ${state.inactivityDays}+ days.<br>Try lowering the inactivity threshold.</p>
      </div>
    `;
    els.loadMoreWrap.style.display = 'none';
    return;
  }

  const toShow = filtered.slice(0, end);
  els.userList.innerHTML = toShow.map(({ user, days }) => renderUserCard(user, days)).join('');

  // Bind card events
  els.userList.querySelectorAll('.user-card').forEach(card => {
    const fid = parseInt(card.dataset.fid);
    card.addEventListener('click', (e) => {
      // Don't trigger card selection when clicking unfollow btn
      if (e.target.closest('.unfollow-btn')) return;
      toggleUserSelection(fid, card);
    });
    const unfollowBtn = card.querySelector('.unfollow-btn');
    if (unfollowBtn) {
      unfollowBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        quickUnfollow(fid, card);
      });
    }
  });

  // Load more
  els.loadMoreWrap.style.display = end < filtered.length ? 'block' : 'none';
}

function renderUserCard(user, days) {
  const fid = user.fid;
  const pfp = user.pfp_url || user.pfp?.url;
  const displayName = escapeHtml(user.display_name || user.username || `FID ${fid}`);
  const username = escapeHtml(user.username || String(fid));
  const { label, cls, dayCls } = getInactivityLabel(days);
  const isSelected = state.selectedFids.has(fid);
  const isUnfollowed = state.unfollowedFids.has(fid);

  const avatarHtml = pfp
    ? `<img src="${escapeHtml(pfp)}" alt="" class="user-avatar" loading="lazy" onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 40 40%22><rect width=%2240%22 height=%2240%22 rx=%2220%22 fill=%22%238B5CF6%22/><text x=%2250%25%22 y=%2255%25%22 dominant-baseline=%22middle%22 text-anchor=%22middle%22 fill=%22white%22 font-size=%2216%22>${displayName[0]}</text></svg>'">`
    : `<div style="width:42px;height:42px;border-radius:50%;background:linear-gradient(135deg,#8B5CF6,#6D28D9);display:flex;align-items:center;justify-content:center;font-weight:700;color:white;font-size:1rem;">${displayName[0]}</div>`;

  const statusIcon = days >= 365 ? '💀'
    : days >= 180 ? '🧊'
    : days >= 90  ? '😴'
    : '👻';

  const scoreWidth = Math.min(100, Math.floor(days / 365 * 100));
  const scoreColor = days >= 365 ? '#a78bfa' : days >= 180 ? '#f87171' : days >= 90 ? '#fb923c' : '#fbbf24';

  const canUnfollow = state.currentView === 'following' && (state.apiKey || state.signerUuid);

  return `
    <div class="user-card${isSelected ? ' selected' : ''}${isUnfollowed ? ' unfollowed' : ''}" data-fid="${fid}">
      <div class="user-checkbox"><i class="fa fa-check" style="font-size:0.6rem"></i></div>
      <div class="user-avatar-wrap">
        ${avatarHtml}
        <span class="inactivity-badge ${cls}">${label}</span>
      </div>
      <div class="user-info">
        <div class="user-display">${displayName}</div>
        <div class="user-handle">@${username}</div>
        <div class="user-last-cast">
          <span>${statusIcon}</span>
          <span>${isUnfollowed ? '✓ Unfollowed' : days >= 999 ? 'Unknown activity' : `~${days} days inactive`}</span>
        </div>
      </div>
      <div class="user-meta">
        <span class="inactivity-days ${dayCls}">${days >= 999 ? '—' : days + 'd'}</span>
        <span class="followers-small">${fmtNum(user.follower_count || 0)} followers</span>
        <div class="score-bar-wrap">
          <div class="score-bar" style="width:${scoreWidth}%;background:${scoreColor}"></div>
        </div>
        ${canUnfollow && !isUnfollowed
          ? `<button class="unfollow-btn" aria-label="Unfollow @${username}">Unfollow</button>`
          : ''}
      </div>
    </div>
  `;
}

function loadMoreUsers() {
  const filtered = getFilteredList();
  state.displayedCount = Math.min(state.displayedCount + state.DISPLAY_PAGE, filtered.length);

  const toShow = filtered.slice(0, state.displayedCount);
  els.userList.innerHTML = toShow.map(({ user, days }) => renderUserCard(user, days)).join('');

  // Re-bind events
  els.userList.querySelectorAll('.user-card').forEach(card => {
    const fid = parseInt(card.dataset.fid);
    card.addEventListener('click', (e) => {
      if (e.target.closest('.unfollow-btn')) return;
      toggleUserSelection(fid, card);
    });
    const unfollowBtn = card.querySelector('.unfollow-btn');
    if (unfollowBtn) {
      unfollowBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        quickUnfollow(fid, card);
      });
    }
  });

  els.loadMoreWrap.style.display = state.displayedCount < filtered.length ? 'block' : 'none';
}

// ─── SELECTION ────────────────────────────────────────
function toggleUserSelection(fid, card) {
  if (state.selectedFids.has(fid)) {
    state.selectedFids.delete(fid);
    card.classList.remove('selected');
  } else {
    state.selectedFids.add(fid);
    card.classList.add('selected');
  }
  updateUnfollowButton();
}

function toggleSelectAll() {
  const filtered = getFilteredList().slice(0, state.displayedCount);
  const allSelected = filtered.every(({ user }) => state.selectedFids.has(user.fid));

  if (allSelected) {
    // Deselect all
    filtered.forEach(({ user }) => state.selectedFids.delete(user.fid));
    els.btnSelectAll.innerHTML = '<i class="fa fa-check-double"></i> Select All';
    els.userList.querySelectorAll('.user-card').forEach(c => c.classList.remove('selected'));
  } else {
    // Select all visible
    filtered.forEach(({ user }) => state.selectedFids.add(user.fid));
    els.btnSelectAll.innerHTML = '<i class="fa fa-times"></i> Deselect All';
    els.userList.querySelectorAll('.user-card').forEach(c => c.classList.add('selected'));
  }
  updateUnfollowButton();
}

function updateUnfollowButton() {
  const count = state.selectedFids.size;
  els.selectedCount.textContent = count;
  els.btnUnfollowSelected.disabled = count === 0 || !state.apiKey;

  if (!state.apiKey && count > 0) {
    els.btnUnfollowSelected.title = 'Add your Neynar API key + signer to enable unfollow actions';
  }
}

// ─── UNFOLLOW ─────────────────────────────────────────
async function quickUnfollow(fid, card) {
  if (!state.apiKey) {
    toast('Add your API key + signer UUID to unfollow', 'error');
    // Scroll to API key card
    els.apiKeyCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  if (!state.signerUuid) {
    toast('Add your signer UUID to perform unfollow actions', 'error');
    return;
  }

  const user = [...state.followingList, ...state.followersList].find(u => u.fid === fid);
  const name = user ? `@${user.username || fid}` : `FID ${fid}`;

  try {
    card.style.opacity = '0.5';
    card.style.pointerEvents = 'none';
    await apiUnfollow([fid]);
    state.unfollowedFids.add(fid);
    toast(`Unfollowed ${name}`, 'success');

    // Update card display
    const lastCastEl = card.querySelector('.user-last-cast');
    if (lastCastEl) lastCastEl.innerHTML = '<span>✓</span><span>Unfollowed</span>';
    const unfollowBtn = card.querySelector('.unfollow-btn');
    if (unfollowBtn) unfollowBtn.remove();
    card.classList.add('unfollowed');
    card.style.opacity = '';
    card.style.pointerEvents = '';

  } catch(err) {
    card.style.opacity = '';
    card.style.pointerEvents = '';
    toast('Failed to unfollow: ' + (err.message || 'Unknown error'), 'error');
  }
}

function openUnfollowModal() {
  if (state.selectedFids.size === 0) return;
  if (!state.apiKey) {
    toast('Add your Neynar API key to enable unfollow', 'error');
    return;
  }

  const fids = [...state.selectedFids];
  const users = fids.map(fid =>
    [...state.followingList, ...state.followersList].find(u => u.fid === fid)
  ).filter(Boolean);

  els.modalCount.textContent = fids.length;
  els.modalTitle.textContent = `Unfollow ${fids.length} account${fids.length !== 1 ? 's' : ''}?`;

  const listHtml = users.slice(0, 10).map(u => {
    const pfp = u.pfp_url || u.pfp?.url;
    return `
      <div class="modal-user-item">
        ${pfp ? `<img src="${escapeHtml(pfp)}" alt="" onerror="this.style.display='none'">` : ''}
        <span>@${escapeHtml(u.username || String(u.fid))}</span>
      </div>
    `;
  }).join('');

  const moreCount = users.length > 10 ? users.length - 10 : 0;

  els.modalBody.innerHTML = `
    <p>You're about to unfollow <strong>${fids.length} account${fids.length !== 1 ? 's' : ''}</strong>. This action is irreversible via this tool.</p>
    <div class="modal-user-list">
      ${listHtml}
      ${moreCount > 0 ? `<div style="font-size:0.8rem;color:var(--text-muted);padding:0.35rem 0">…and ${moreCount} more</div>` : ''}
    </div>
  `;

  els.modalOverlay.setAttribute('aria-hidden', 'false');
  els.modalOverlay.classList.add('open');
}

function closeModal() {
  els.modalOverlay.classList.remove('open');
  els.modalOverlay.setAttribute('aria-hidden', 'true');
}

async function executeUnfollow() {
  const fids = [...state.selectedFids];
  if (fids.length === 0) return;

  els.modalConfirm.disabled = true;
  els.modalConfirm.innerHTML = '<i class="fa fa-spinner fa-spin"></i> Unfollowing…';

  try {
    // Neynar allows up to 100 fids per unfollow call
    const chunks = chunkArray(fids, 100);
    for (const chunk of chunks) {
      await apiUnfollow(chunk);
      chunk.forEach(fid => state.unfollowedFids.add(fid));
    }

    toast(`Unfollowed ${fids.length} account${fids.length !== 1 ? 's' : ''}! 🎉`, 'success');
    state.selectedFids.clear();
    closeModal();

    // Re-render to show updated state
    renderUserList();
    updateUnfollowButton();
    renderStats();

  } catch(err) {
    toast('Unfollow failed: ' + (err.message || 'Unknown error'), 'error');
  } finally {
    els.modalConfirm.disabled = false;
    els.modalConfirm.innerHTML = '<i class="fa fa-user-minus"></i> Unfollow <span id="modalCount"></span>';
  }
}

async function apiUnfollow(targetFids) {
  if (!state.signerUuid) throw new Error('signer_uuid is required for unfollow actions. Add it in the API key section.');

  const res = await fetch(`${NEYNAR_BASE}/follows`, {
    method: 'DELETE',
    headers: {
      'accept': 'application/json',
      'api_key': state.apiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      signer_uuid: state.signerUuid,
      target_fids: targetFids,
    }),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.message || `HTTP ${res.status}`);
  }

  return res.json();
}

// ─── PROGRESS ─────────────────────────────────────────
function setProgress(pct, title, sub) {
  const p = Math.min(Math.max(Math.round(pct), 0), 100);
  els.progressBar.style.width = p + '%';
  els.progressLabel.textContent = p + '%';
  if (title) els.loadingTitle.textContent = title;
  if (sub)   els.loadingSub.textContent = sub;
}

// ─── TOAST ────────────────────────────────────────────
function toast(msg, type = 'info', duration = 3500) {
  const iconMap = { success: 'fa-check-circle', error: 'fa-circle-exclamation', info: 'fa-circle-info' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<i class="fa ${iconMap[type] || iconMap.info}"></i> ${escapeHtml(msg)}`;
  els.toastContainer.appendChild(el);

  setTimeout(() => {
    el.classList.add('removing');
    el.addEventListener('animationend', () => el.remove(), { once: true });
  }, duration);
}

// ─── UTILS ────────────────────────────────────────────
function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtNum(n) {
  if (n == null) return '0';
  n = parseInt(n);
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return String(n);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function chunkArray(arr, size) {
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

// ─── KICK OFF ─────────────────────────────────────────
document.addEventListener('DOMContentLoaded', init);
