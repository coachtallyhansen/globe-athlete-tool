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

  function choices(a, roster, catalog, legacy) {
    if (!a || !a.name || roster.filter(r => r.id === a.id).length !== 1 ||
        roster.filter(r => normalize(r.name) === normalize(a.name)).length !== 1) return [];
    const result = new Map();
    const matches = catalog.filter(p => (p.id === a.id || (a.athleteId && p.id === a.athleteId)) && p.gender === a.gender &&
      p.year === a.year && normalize(p.name) === normalize(a.name) &&
      p.sport && /^[a-f0-9]{32}\.webp$/.test(p.file));
    for (const p of matches) {
      if (matches.filter(q => q.sport === p.sport).length !== 1) continue;
      result.set(p.sport, {sport:p.sport, url:'athlete-data/portraits/' + p.file});
    }
    for (const p of legacy) {
      const sport = sportName(p.sport);
      if (!result.has(sport)) result.set(sport, {...p, sport});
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
      badge.textContent = current.sport;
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
    root.addEventListener('globe-primary-sport-changed', e => {
      const saved = e.detail?.athlete;
      if (!saved) return;
      const athlete = root.AthleteRoster.byId(DATA.athletes,saved.id);
      if (!athlete || athlete.name !== saved.name) return;
      athlete.primarySport = saved.primarySport;
      athlete.primarySportIcon = saved.primarySportIcon;
      if (new URLSearchParams(location.hash.slice(1)).get('athlete') === (athlete.athleteId||saved.id)) {
        selected = null;
        render();
      }
    });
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
