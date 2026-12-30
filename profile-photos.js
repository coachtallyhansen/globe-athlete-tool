// Only approved, already cropped assets belong in the public catalog.
// A profile id currently identifies a sheet row, so also verify the roster identity.
(function (root) {
  'use strict';
  const normalize = value => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const sportName = value => ({
    'Girls Basketball':'Basketball', 'Boys Basketball':'Basketball',
    'Girls Soccer':'Soccer', 'Boys Soccer':'Soccer', 'Track':'Track & Field',
    '⚽':'Soccer','🏈':'Football','🏃':'Cross Country','🏃‍♂️':'Cross Country','🏃‍♀️':'Cross Country'
  }[value] || value);

  const rosterApi = typeof module !== 'undefined' ? require('./athlete-roster.js') : root.AthleteRoster;
  const currentYear = 2026;
  function choices(a, roster, catalog, legacy) {
    if (!a || !a.name || roster.filter(r => r.id === a.id).length !== 1 ||
        roster.filter(r => normalize(r.name) === normalize(a.name)).length !== 1) return [];
    const active = new Set(rosterApi.profileSports(a));
    const result = new Map();
    const latest = new Map();
    for (const p of catalog) {
      const sport = sportName(p.sport);
      const year = p.sourceYear ?? currentYear;
      if (!(p.id === a.id || (a.athleteId && p.id === a.athleteId)) ||
          p.gender !== a.gender || p.year !== a.year || normalize(p.name) !== normalize(a.name) ||
          !active.has(sport) || !Number.isInteger(year) || year > currentYear ||
          !/^[a-f0-9]{32}\.webp$/.test(p.file)) continue;
      const old = latest.get(sport);
      if (!old || year > old.year) latest.set(sport, {year, photo:p});
      else if (year === old.year && old.photo?.file !== p.file) old.photo = null;
    }
    for (const [sport, {year, photo:p}] of latest) {
      if (!p) continue; // Equal-season conflicts require review.
      result.set(sport, {sport, sourceYear:year, position:p.position==='center top'?'center top':undefined, url:'athlete-data/portraits/' + p.file});
    }
    for (const p of legacy) {
      const sport = sportName(p.sport);
      if (active.has(sport) && !latest.has(sport) && !result.has(sport)) result.set(sport, {...p, sport});
    }
    const primary = sportName(a.primarySport || a.primarySportIcon);
    const list = [...result.values()];
    return list.sort((p,q) => Number(q.sport === primary) - Number(p.sport === primary));
  }
  if (typeof module !== 'undefined') { module.exports = {choices}; return; }

  const initial = new URLSearchParams(root.location.hash.slice(1));
  root.addEventListener('DOMContentLoaded', () => {
    const head = document.querySelector('#profile .profileHead');
    if (!head) return;
    const hero = document.createElement('div');
    hero.className = 'heroPhoto';
    hero.id = 'heroPhoto';
    hero.setAttribute('role', 'img');
    const switcher = document.createElement('div');
    switcher.className = 'photoChoices';
    switcher.setAttribute('role','group');
    switcher.setAttribute('aria-label','View another sport photo');
    head.after(hero,switcher);
    let loaded = false, sprite, football, viewed, selected;
    let requested = initial.get('sport');
    const originals = ['Heber Hansen','Braden Wager','Ben Layton','Landon Rios','Daniel Ramos'];
    function previous(name) {
      const available = [];
      const index = originals.indexOf(name);
      if (index >= 0 && football) available.push({
        sport:'Football', url:football, size:'500% 100%', position:index*25+'% center'
      });
      const p = root.ATHLETE_PHOTOS?.[name];
      if (sprite && p) available.push({
        sport:p.sport, url:sprite, size:'500% 800%', position:p.col*25+'% '+p.row*100/7+'%'
      });
      if (name === 'Heber Hansen') available.push({sport:'Soccer',url:'athlete-data/heber-soccer.webp?v=1'});
      return available;
    }
    function render() {
      const id = new URLSearchParams(location.hash.slice(1)).get('athlete');
      const athlete = DATA.athletes.find(a => a.id === id || a.athleteId === id);
      const name = document.getElementById('pname').textContent;
      const key = JSON.stringify([id,name,athlete?.year]);
      if (key !== viewed) selected = null;
      viewed = key;
      const options = athlete?.name === name ?
        choices(athlete,DATA.athletes,root.GLOBE_APPROVED_PHOTOS || [],athlete.rosterOnly ? [] : previous(name)) : [];
      if (requested && id === initial.get('athlete') && options.some(p => p.sport === requested)) {
        selected = requested;
        requested = null;
      }
      const current = options.find(p => p.sport === selected) || options[0];
      hero.replaceChildren();
      switcher.replaceChildren();
      hero.style.backgroundImage = 'none';
      hero.setAttribute('aria-label',name + (current ? ' · '+current.sport : ' · No photo'));
      if (!current) {
        const empty = document.createElement('div');
        empty.className = 'photoEmpty';
        const text = document.createElement('div');
        const initials = document.createElement('b');
        initials.textContent = name.trim().split(/\s+/).map(x => x[0]).join('').slice(0,2).toUpperCase();
        const label = document.createElement('small');
        label.textContent = loaded ? 'PHOTO COMING SOON' : 'LOADING PHOTO';
        text.append(initials,label); empty.append(text); hero.append(empty);
        return;
      }
      const badge = document.createElement('span');
      badge.className = 'photoSport';
      badge.textContent = current.sport + (current.sourceYear && current.sourceYear < currentYear ? ' · '+current.sourceYear+'–'+String(current.sourceYear+1).slice(-2) : '');
      hero.append(badge);
      hero.style.backgroundImage = 'linear-gradient(transparent 58%,rgba(9,9,9,.68)),url("'+current.url+'")';
      hero.style.backgroundSize = '100% 100%,'+(current.size || 'cover');
      hero.style.backgroundPosition = 'center,'+(current.position || 'center');
      if (options.length > 1) for (const p of options) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = p.sport;
        button.setAttribute('aria-pressed',String(p === current));
        button.onclick = () => {
          selected = p.sport;
          render();
          switcher.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
        };
        switcher.append(button);
      }
    }
    const open = root.openProfile;
    root.openProfile = id => { open(id); render(); };
    const load = async url => {
      const response = await fetch(url);
      if (!response.ok) throw Error('Photo asset unavailable');
      return 'data:image/webp;base64,'+(await response.text()).trim();
    };
    render();
    if(root.GLOBE_DIRECTORY_PREVIEW){loaded=true;render();return}
    Promise.allSettled([
      load('athlete-data/photo-sprite-tiny.b64?v=1').then(src => {sprite=src}),
      load('athlete-data/football-crops-2.b64?v=2').then(src => {football=src})
    ]).then(() => { loaded=true; render(); });
  });
})(typeof window === 'undefined' ? globalThis : window);
