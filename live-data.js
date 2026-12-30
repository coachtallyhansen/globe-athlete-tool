// Live sanitized Google Sheet sync for the Globe Athlete Tool.
// Falls back to the bundled snapshot if config.js has no endpoint or the endpoint is unavailable.
(function(){
  const REFRESH_MS = 60000;
  const SPORT_FILTER_PREVIEW = true;
  let timer = null;
  let syncing = false;
  let lastGeneratedAt = null;
  let lastSuccessfulRefresh = 0;

  let sportFilterInstalled = false;
  let sportFilterEl = null;
  let baseDraw = null;

  const SPORT_ORDER = Object.keys(AthleteRoster.sportIcons);
  const sportIcon = name => AthleteRoster.sportIcons[name] || '';
  function escapeHtml(value){
    return String(value == null ? '' : value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;').replace(/'/g,'&#39;');
  }

  function refreshSportOptions(){
    if (!SPORT_FILTER_PREVIEW || !sportFilterEl || typeof DATA === 'undefined' || !DATA || !Array.isArray(DATA.athletes)) return;
    const genderEl = document.querySelector('input[name=gender]:checked');
    const gender = genderEl && !document.getElementById('board').classList.contains('directory') ? genderEl.value : null;
    const selected = sportFilterEl.value || 'All';
    const available = new Set();
    DATA.athletes.forEach(a => { if (!gender || a.gender === gender || a.rosterOnly) (a.sports || []).forEach(s => available.add(s)); });
    const ordered = SPORT_ORDER.filter(s => available.has(s));
    [...available].filter(s => !ordered.includes(s)).sort().forEach(s => ordered.push(s));
    sportFilterEl.innerHTML = '<option value="All">All Sports</option>' + ordered.map(name => {
      const icon = sportIcon(name);
      return `<option value="${escapeHtml(name)}">${icon ? escapeHtml(icon) + ' ' : ''}${escapeHtml(name)}</option>`;
    }).join('');
    sportFilterEl.value = available.has(selected) ? selected : 'All';
  }

  function sportFilteredDraw(){
    if (!SPORT_FILTER_PREVIEW || !sportFilterEl || typeof baseDraw !== 'function' || typeof DATA === 'undefined' || !DATA || !Array.isArray(DATA.athletes)) { if (typeof baseDraw === 'function') baseDraw(); return; }
    const selected = sportFilterEl.value || 'All';
    if (selected === 'All') { baseDraw(); return; }
    const full = DATA.athletes.slice();
    const filtered = full.filter(a => Array.isArray(a.sports) && a.sports.includes(selected));
    DATA.athletes.splice(0, DATA.athletes.length, ...filtered);
    try {
      baseDraw();
      const status = document.getElementById('status');
      if (status && !status.textContent.includes(selected)) status.textContent += ` · ${sportIcon(selected) ? sportIcon(selected) + ' ' : ''}${selected}`;
    } finally { DATA.athletes.splice(0, DATA.athletes.length, ...full); }
  }

  function installSportFilterPreview(){
    if (!SPORT_FILTER_PREVIEW || sportFilterInstalled) return;
    const filters = document.querySelector('.filters');
    const year = document.getElementById('year');
    if (!filters || !year || typeof window.draw !== 'function') return;
    sportFilterInstalled = true;
    baseDraw = window.draw;
    window.draw = sportFilteredDraw;
    window.addEventListener('globe-directory',refreshSportOptions);
    sportFilterEl = document.createElement('select');
    sportFilterEl.id = 'sportFilter';
    sportFilterEl.title = 'Filter leaderboard by sport';
    sportFilterEl.setAttribute('aria-label', 'Filter leaderboard by sport');
    sportFilterEl.innerHTML = '<option value="All">All Sports</option>';
    year.insertAdjacentElement('afterend', sportFilterEl);
    sportFilterEl.addEventListener('change', sportFilteredDraw);
    document.querySelectorAll('input[name=gender]').forEach(x => x.addEventListener('change', () => { refreshSportOptions(); sportFilteredDraw(); }));
    ['year','rank'].forEach(id => { const node = document.getElementById(id); if (node) node.addEventListener('change', sportFilteredDraw); });
    const search = document.getElementById('search'); if (search) search.addEventListener('input', sportFilteredDraw);
    refreshSportOptions();
  }

  function setBadge(mode, detail){
    const brand = document.querySelector('.brand'); if (!brand) return;
    let badge = document.getElementById('dataSourceBadge');
    if (!badge) { badge = document.createElement('span'); badge.id = 'dataSourceBadge'; badge.style.cssText = 'display:inline-block;margin-left:10px;padding:4px 7px;border-radius:999px;font-size:9px;letter-spacing:.1em;font-weight:900;vertical-align:middle;border:1px solid #3a3a3a;color:#aaa;background:#151515'; brand.appendChild(badge); }
    if (mode === 'live') { badge.textContent = 'LIVE SHEET'; badge.style.color = '#8cf0aa'; badge.style.borderColor = '#285d38'; badge.style.background = '#102217'; badge.title = detail || 'Live sanitized data from the master Google Sheet'; }
    else if (mode === 'syncing') { badge.textContent = 'SYNCING'; badge.style.color = '#f2c66d'; badge.style.borderColor = '#5e4a20'; badge.style.background = '#231d10'; badge.title = 'Refreshing athlete data. Showing the latest available data until the sheet loads.'; }
    else { badge.textContent = 'SNAPSHOT'; badge.style.color = '#aaa'; badge.style.borderColor = '#3a3a3a'; badge.style.background = '#151515'; badge.title = (detail || 'Bundled preview data') + (lastGeneratedAt ? ' · Last live sync: '+lastGeneratedAt : (window.GLOBE_SNAPSHOT_AT ? ' · Snapshot: '+window.GLOBE_SNAPSHOT_AT : '')); }
  }
  function validPayload(p){ return !!(p && p.ok !== false && Array.isArray(p.athletes) && p.athletes.length); }
  function replaceAthletes(payload){
    if (typeof DATA === 'undefined' || !DATA || !Array.isArray(DATA.athletes)) return false;
    const rows = payload.athletes;
    const incoming = window.AthleteRoster ? AthleteRoster.combine(rows,window.GLOBE_ATHLETE_ROSTER) : rows;
    DATA.athletes.splice(0, DATA.athletes.length, ...incoming);
    window.globeReviewDataSource='Live Sheet · '+String(payload.generatedAt||'timestamp unavailable');
    lastGeneratedAt = payload.generatedAt || null;
    lastSuccessfulRefresh = Date.now();
    const count = document.getElementById('athleteCount'); if (count) count.textContent = `${DATA.athletes.length} athletes loaded`;
    if (SPORT_FILTER_PREVIEW && sportFilterInstalled) { refreshSportOptions(); sportFilteredDraw(); } else if (typeof draw === 'function') draw();
    const profile = document.getElementById('profile');
    if (profile) {
      const id = new URLSearchParams(location.hash.replace(/^#/, '')).get('athlete');
      if (id && window.AthleteRoster?.byId(DATA.athletes,id) && typeof window.openProfile === 'function') window.openProfile(id);
      else if (id && window.AthleteRoster?.validId(id)) window.showBoard();
    }
    return true;
  }
  async function fetchWithTimeout(url, ms){
    const controller = new AbortController(); const t = setTimeout(() => controller.abort(), ms);
    try { const sep = url.includes('?') ? '&' : '?'; const r = await fetch(url + `${sep}t=${Date.now()}`, { cache: 'no-store', signal: controller.signal }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); }
    finally { clearTimeout(t); }
  }
  async function sync(){
    const url = String(window.ATHLETE_DATA_URL || '').trim();
    if (!url) { setBadge('snapshot', 'Live Sheet endpoint not connected yet'); return; }
    if (syncing) return; syncing = true; setBadge('syncing');
    try {
      const payload = await fetchWithTimeout(url, 15000);
      if (!validPayload(payload)) throw new Error(payload && payload.error ? payload.error : 'Invalid athlete payload');
      replaceAthletes(payload);
      const when = lastGeneratedAt ? new Date(lastGeneratedAt).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'}) : '';
      setBadge('live', when ? `Live Sheet · refreshed ${when}` : 'Live Sheet connected');
    } catch (err) { console.warn('Live athlete sync failed; using current data.', err); setBadge('snapshot', 'Live sync unavailable; showing last loaded data'); }
    finally { syncing = false; }
  }
  // Returning to the leaderboard uses the same data as the profile and refreshes an old sync.
  window.globeRefreshData=()=>{if(!lastSuccessfulRefresh||Date.now()-lastSuccessfulRefresh>=15000)return sync();};
  function loadConfigThenStart(){
    installSportFilterPreview();
    if(window.GLOBE_DIRECTORY_PREVIEW)return;
    setBadge('syncing');
    const s = document.createElement('script'); s.src = `config.js?v=${Date.now()}`;
    s.onload = () => { sync(); timer = setInterval(sync, REFRESH_MS); document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); }); };
    s.onerror = () => setBadge('snapshot', 'Could not load live-data configuration');
    document.head.appendChild(s);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loadConfigThenStart, {once:true}); else loadConfigThenStart();
})();

