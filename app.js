const defaults = {year:'2026', origins:['Canada','USA'], types:['Album'], similarity:0, popularity:100, experimentation:50, energy:40};
const metricLabels = {similarity:'Min. fit',popularity:'Max. tags',experimentation:'Experiment',energy:'Energy'};
const initialLikes = document.getElementById('initial-likes')?.textContent;
const storageKey = initialLikes ? 'side-street-personal-v1' : 'side-street-albums-v1';
const state = {filters:structuredClone(defaults), seeds:[], saved:[], feedback:{}, search:'', sort:'recommended', editing:false, likes:null, mix:0};
if (initialLikes) {
  state.likes = JSON.parse(initialLikes);
  state.mix = 60;
}
try {
  const legacy = JSON.parse(localStorage.getItem('side-street-v1'));
  if (legacy?.seeds) state.seeds = legacy.seeds;
  const stored = JSON.parse(localStorage.getItem(storageKey));
  if (!stored && initialLikes) {
    const previous = JSON.parse(localStorage.getItem('side-street-albums-v1'));
    state.saved = previous?.saved ?? [];
    state.feedback = previous?.feedback ?? {};
    state.seeds = previous?.seeds ?? state.seeds;
  }
  if (stored) Object.assign(state, {filters:{...state.filters,...stored.filters}, seeds:stored.seeds ?? [], saved:stored.saved ?? [], feedback:stored.feedback ?? {},likes:stored.likes ?? null,mix:stored.mix ?? 0});
} catch {}
const catalog = indexedRows.map(indexedRelease);
const byReleaseId = new Map(catalog.map(r=>[r.id,r]));
const batchSize = 40;
let shown = batchSize;
let view = 'discover';

let noticeTimer;
const byId = id => document.getElementById(id);
const escapeText = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

function persist() {
  const {filters,seeds,saved,feedback,likes,mix} = state;
  try { localStorage.setItem(storageKey,JSON.stringify({filters,seeds,saved,feedback,likes,mix})); }
  catch { return false; }
  return true;
}

function announce(message) {
  byId('notice').textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { byId('notice').textContent = ''; }, 2800);
}

function selectOptions(options, chosen) {
  return options.map(([value,label]) => `<option value="${value}" ${chosen === value ? 'selected' : ''}>${label}</option>`).join('');
}

function choices(key, values) {
  return values.map(value => `<label class="choice"><input type="checkbox" name="${key}" value="${value}" ${state.filters[key].includes(value) ? 'checked' : ''}><span>${value}</span></label>`).join('');
}

function renderControls() {
  const controls = byId('controls');
  byId('filter-drawer').hidden = view !== 'discover';
  if (view !== 'discover') return;
  const years = [2026,2025,2024];
  if (!years.includes(Number(state.filters.year)) && state.filters.year !== 'all') state.filters.year = 'all';
  controls.innerHTML = `<div class="side-title"><h2>Tuning</h2><button class="link" data-cmd="reset">Reset</button></div>
    <fieldset class="filter"><legend>Release year</legend><select name="year" aria-label="Release year">${selectOptions([['all','All years'],...years.map(year => [String(year),year])],state.filters.year)}</select></fieldset>
    <fieldset class="filter"><legend>Artist origin</legend><div class="choices">${choices('origins',['Canada','USA'])}</div></fieldset>
    <fieldset class="filter"><legend>Release type</legend><div class="choices">${choices('types',['Album','EP','Single'])}</div></fieldset>
    <fieldset class="filter"><legend>Sound profile</legend><div class="sliders">${Object.entries(metricLabels).map(([key,label]) => `<label for="range-${key}"><span class="slider-label"><span>${label}</span><output for="range-${key}">${state.filters[key]}</output></span><input id="range-${key}" aria-label="${label}" type="range" name="${key}" min="0" max="100" value="${state.filters[key]}"></label>`).join('')}</div><details class="guide"><summary>How tuning works</summary><p class="subtext">Min. fit sets the lowest profile score. Max. tags limits artist tag activity. Energy and experimentation allow a 25-point range in either direction. Closer energy and experimentation values move releases up the recommended queue. Sound estimates use genre tags. Unprofiled records appear at minimum fit 0. Tag activity estimates MusicBrainz tagging volume; unknown activity appears at maximum 100.</p></details></fieldset>`;
}

function seedBox() {
  const editable = view === 'taste' || state.editing;
  const chips = state.seeds.map((seed,index) => `<span class="chip">${escapeText(seed)} ${editable ? `<button class="seed-remove" type="button" data-cmd="remove-seed" data-index="${index}" aria-label="Remove ${escapeText(seed)}">×</button>` : ''}</span>`).join('');
  const note = unresolved.length ? 'No unambiguous tagged artist found for '+escapeText(unresolved.join(', '))+'.' : seedTags.length ? 'Matching tags: '+escapeText(seedTags.join(', ')) : 'Add an artist to match shared genres.';
  return `<div class="seed-box"><div class="seed-label"><span class="caps">Seed artists</span>${chips}${view === 'discover' ? `<button type="button" class="link" data-cmd="edit-seeds">${editable ? 'Done' : 'Edit artists'}</button>` : ''}</div>
    <p>${note}</p>${editable ? `<form class="seed-form" id="seed-form"><input type="text" id="seed-input" aria-label="Artist name" placeholder="Enter an artist name" maxlength="100" required><button class="button" type="submit">Add artist</button></form>
    <p><button type="button" class="link" data-cmd="sample">Add example seeds</button> · Radiohead, Portishead and Massive Attack</p>` : ''}</div>`;
}

function renderPage() {
  const hash = location.hash.slice(1);
  view = hash === 'taste' ? 'taste' : 'discover';
  document.body.dataset.view = view;
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === '#' + view) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  renderControls();
  byId('filter-drawer').open = true;
  byId('results').innerHTML = '<div id="history-area"></div><div id="seed-area"></div><div id="release-list"></div>';
  renderSeeds();
  byId('history-area').innerHTML = likesPanel();
  if(view==='taste') bindLikes();
  renderReleases();
}

function renderSeeds() {
  byId('seed-area').innerHTML = seedBox();
}

let seedTags=[],unresolved=[];
function baseScore(r){
  const m=r.metrics, f=state.filters;
  const sound=m.energy===null?null:100-(Math.abs(f.energy-m.energy)+Math.abs(f.experimentation-m.experimentation))/2;
  if(!seedTags.length)return sound===null?null:Math.round(sound);
  const overlap=seedTags.filter(t=>r.tags.includes(t)).length;
  return Math.round((sound??50)*.5+50*Math.min(1,overlap/Math.min(2,seedTags.length)));
}
function score(r) {
  const base = baseScore(r);
  if (!state.likes || !state.mix) return base;
  const historyFit = affinity.get(r.id)?.fit ?? 0;
  if (base === null && !historyFit) return null;
  return Math.round(((base ?? 50)*(100-state.mix)+historyFit*state.mix)/100);
}
function visibleReleases(){
  const f=state.filters;
  return catalog.filter(r=>{
    const m=r.metrics,fit=score(r);
    return (f.year==='all'||String(r.year)===f.year) && (!seedTags.length || r.tags.some(t=>seedTags.includes(t))) && f.origins.includes(r.origin)&&f.types.includes(r.type)&&state.feedback[r.id]!=='less'
      && (fit===null?f.similarity===0:fit>=f.similarity)
      && (m.popularity===null?f.popularity===100:m.popularity<=f.popularity)
      && (m.energy===null || Math.abs(m.energy-f.energy)<=25 && Math.abs(m.experimentation-f.experimentation)<=25);
  }).sort((a,b)=>{
    if(state.sort==='obscure')return (a.metrics.popularity??101)-(b.metrics.popularity??101);
    if(state.sort==='year')return b.date-a.date;
    return Number(state.feedback[b.id]==='more')-Number(state.feedback[a.id]==='more')||(score(b)??-1)-(score(a)??-1)||Number(Boolean(b.coverId))-Number(Boolean(a.coverId))||b.date-a.date;
  });
}
function updateDesk() {
  const tags = new Set();
  unresolved = [];
  for (const seed of state.seeds) {
    const name = seed.trim().toLowerCase();
    const matches = Object.hasOwn(seedDirectory,name) ? seedDirectory[name] : [];
    if (!matches.length) unresolved.push(seed);
    matches.forEach(t=>tags.add(t));
  }
  seedTags = [...tags];
  shown = batchSize;
  renderPage();
}
function cover(r, first=false){
  return `<img class="queue-art" loading="${first?'eager':'lazy'}" decoding="async" src="https://coverartarchive.org/${r.coverId ? 'release/'+r.coverId : 'release-group/'+r.id}/front-500" alt="Cover for ${escapeText(r.title)}">`;
}
document.addEventListener('error',event=>{
  if(event.target.matches?.('img.queue-art')){
    const placeholder=document.createElement('span');placeholder.className='missing-art';placeholder.textContent='Cover unavailable';event.target.replaceWith(placeholder);
  }
},true);
function card(release, inCrate = false) {
  const {id,title,artist,art,type,year,location,note,genre,metrics} = release;
  const saved = state.saved.includes(id);
  const feedback = state.feedback[id];
  return `<article class="card${inCrate ? ' crate-info' : ''}">${inCrate ? '' : `${cover(release)}`}<div class="card-body">
    <div class="card-line"><p class="meta">${escapeText(type)} / ${year||'Unknown year'} / ${escapeText(location)}</p><span class="readout"><small>FIT</small> ${score(release)??'—'}</span></div><h3>${escapeText(title)}</h3><p class="artist">${escapeText(artist)}</p>
    ${state.mix && affinity.has(id) ? `<p class="match-reason">From your likes · ${escapeText(affinity.get(id).tags.join(' / '))}</p>` : ''}
    <p class="note">${escapeText(release.tags.slice(0,5).join(' · ')||'Genre unlisted')}</p><details class="sound-details"><summary>Sound profile &amp; credits</summary><p class="subtext">Energy ${metrics.energy??'unknown'} · Experimentation ${metrics.experimentation??'unknown'} · Tag activity ${metrics.popularity??'unknown'} · <a href="https://musicbrainz.org/release-group/${id}" target="_blank" rel="noopener">Credits ↗</a></p></details>
    <div class="card-actions" data-release="${id}" aria-label="Actions for ${escapeText(title)}">
      <button class="action" data-cmd="save" aria-pressed="${saved}">${saved ? '✓ Saved' : '+ Save'}</button>
      <button class="action" data-cmd="more" aria-pressed="${feedback === 'more'}">More like this</button>
      <button class="action" data-cmd="less" aria-pressed="${feedback === 'less'}">Less like this</button>
    </div></div></article>`;
}

function renderQueue(releases) {
  if (!releases.length) return '<p class="empty">No releases in range. Adjust the tuning controls.</p>';
  return releases.map((r,i) => `<div class="queue-row"><div class="sleeve">${cover(r,i===0)}</div>${card(r,true)}</div>`).join('');
}

function grid(releases, empty) {
  return releases.length ? `<div class="grid">${releases.map(release => card(release)).join('')}</div>` : `<p class="empty">${empty}</p>`;
}

function outsideIndex(ids) {
  return ids.filter(id=>!byReleaseId.has(id) && /^[a-f0-9-]{36}$/i.test(id)).map(id=>{
    const rating=state.feedback[id];
    return `<div class="empty" data-release="${id}"><a href="https://musicbrainz.org/release-group/${id}" target="_blank" rel="noopener">Previously selected release ↗</a> · Outside this index
      ${state.saved.includes(id)?'<button class="action" data-cmd="save">Remove from saved</button>':''}
      ${['more','less'].includes(rating)?`<button class="action" data-cmd="${rating}">Clear rating</button>`:''}</div>`;
  }).join('');
}

function renderReleases() {
  const list = byId('release-list');
  if (view === 'taste') {
    const saved = state.saved.map(id => byReleaseId.get(id)).filter(Boolean);
    const rated = catalog.filter(release => state.feedback[release.id]);
    list.innerHTML = `<section class="taste-section"><div class="results-head"><h2>Saved releases</h2><span class="meta">${state.saved.length} saved</span></div>${saved.length || !state.saved.length ? grid(saved,'Save a release from Discover to find it here.') : ''}${outsideIndex(state.saved)}</section>
      <section class="taste-section"><div class="results-head"><h2>Feedback</h2><span class="meta">${Object.keys(state.feedback).length} rated</span></div><p class="subtext feedback-note">Select an active feedback button again to clear your rating.</p>${rated.length || !Object.keys(state.feedback).length ? grid(rated,'Use More like this or Less like this on any release.') : ''}${outsideIndex(Object.keys(state.feedback))}</section>`;
    return;
  }
  const releases = visibleReleases();
  list.innerHTML = `<div class="results-head"><div><h2>${view === 'discover' ? 'Discovery queue' : 'All releases'}</h2><p class="subtext" aria-live="polite">${releases.length.toLocaleString()} ${releases.length === 1 ? 'release' : 'releases'} matched / Showing ${Math.min(shown,releases.length).toLocaleString()}</p></div>
    <select name="sort" aria-label="Sort releases">${selectOptions([['recommended','Recommended'],['obscure','Least tag activity'],['year','Newest first']],state.sort)}</select></div>
    ${view === 'discover' ? renderQueue(releases.slice(0,shown)) : grid(releases,'No releases match your search.')} ${shown<releases.length?'<button class="button" data-cmd="more-results">Show more releases</button>':''}`;
}

document.addEventListener('input', event => {
  const input = event.target;
  if (input.name === 'likesMix') {
    state.mix = Number(input.value);
    input.parentNode.querySelector('output').value = state.mix+'%';
    state.sort = 'recommended';
  } else if (input.matches('input[type="range"]')) {
    state.filters[input.name] = Number(input.value);
    input.parentNode.querySelector('output').value = input.value;
  } else if (input.matches('.search')) state.search = input.value;
  else return;
  persist();
  shown=batchSize;
  renderReleases();
});

document.addEventListener('change', event => {
  const input = event.target;
  if (input.name === 'year') state.filters.year = input.value;
  else if (input.name === 'sort') state.sort = input.value;
  else if (input.matches('.choice input')) {
    state.filters[input.name] = [...document.querySelectorAll(`input[name="${input.name}"]:checked`)].map(choice => choice.value);
  } else return;
  persist();
  shown=batchSize;
  renderReleases();

  if (input.name === 'sort') document.querySelector('[name=sort]').focus();
});

document.addEventListener('submit', event => {
  if (event.target.id !== 'seed-form') return;
  event.preventDefault();
  const input = byId('seed-input');
  const name = input.value.trim();
  if (!name) { announce('Enter an artist name.'); return; }
  if (state.seeds.some(seed => seed.toLowerCase() === name.toLowerCase())) { announce('This seed artist is already added.'); return; }
  state.seeds.push(name);
  const stored = persist();
  updateDesk();
  byId('seed-input').focus();
  announce(stored ? 'Seed artist added.' : 'Seed artist added for this session.');
});

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-cmd]');
  if (!button) return;
  const cmd = button.dataset.cmd;
  if(cmd==='more-results'){shown+=batchSize;renderReleases();return;}
  if (cmd === 'reset') {
    state.filters = structuredClone(defaults);
    state.sort = 'recommended';
    persist();
    updateDesk();
    document.querySelector('[data-cmd=reset]').focus();
    return;
  }
  if (cmd === 'edit-seeds') {
    state.editing = !state.editing;
    renderSeeds();
    (byId('seed-input') || document.querySelector('[data-cmd=edit-seeds]')).focus();
    return;
  }
  if (cmd === 'sample' || cmd === 'remove-seed') {
    if (cmd === 'remove-seed') state.seeds.splice(Number(button.dataset.index),1);
    else for (const name of ['Radiohead','Portishead','Massive Attack']) {
      if (!state.seeds.some(seed => seed.toLowerCase() === name.toLowerCase())) state.seeds.push(name);
    }
    persist();
    updateDesk();
    byId('seed-input').focus();
    return;
  }
  const release = button.closest('[data-release]');
  if (!release) return;
  const id = release.dataset.release;
  let message;
  if (cmd === 'save') {
    const saved = state.saved.includes(id);
    state.saved = saved ? state.saved.filter(item => item !== id) : [...state.saved,id];
    message = saved ? 'Removed from saved releases.' : 'Release saved.';
  } else {
    if (state.feedback[id] === cmd) {
      delete state.feedback[id];
      message = 'Feedback cleared.';
    } else {
      state.feedback[id] = cmd;
      message = cmd === 'less' ? 'Release hidden from Discover.' : 'Release moved up in Discover.';
    }
  }
  const stored = persist();
  const group = release.closest('.taste-section');
  const index = group ? [...group.parentNode.children].indexOf(group) : null;
  renderReleases();
  const scope = index === null ? byId('release-list') : byId('release-list').children[index];
  const next = scope?.querySelector(`[data-release="${id}"] [data-cmd="${cmd}"]`) || scope?.querySelector('button, select');
  if (next) next.focus({preventScroll:true});
  announce(stored ? message : message + ' Changes apply to this session.');
});

indexAffinity();
window.addEventListener('hashchange',()=>{view=location.hash==='#taste'?'taste':'discover';updateDesk();});
view=location.hash==='#taste'?'taste':'discover';
updateDesk();
