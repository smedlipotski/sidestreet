// Import stays in the browser. Only a compact taste summary is persisted.
function readRows(source, separator) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (source[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && !field.trim()) {
      quoted = true;
      field = '';
    } else if (ch === separator) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = '';
      if (ch === '\r' && source[i+1] === '\n') i++;
    } else field += ch;
  }
  if (quoted) throw Error('A quoted field is unfinished. Check the CSV and try again.');
  row.push(field.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function parseLikes(text) {
  const source = text.replace(/^\uFEFF/, '');
  const first = source.trimStart().split(/[\r\n]/,1)[0];
  const delimiters = [',',';','\t'];
  const width = sep => first.replace(/"(?:[^"]|"")*"/g,'').split(sep).length;
  const separator = delimiters.sort((a,b)=>width(b)-width(a))[0];
  const rows = readRows(source, separator);
  if (!rows.length || rows[0].length < 2) throw Error('Choose a CSV with separate artist and song columns.');
  const headers = rows[0].map(value=>value.toLowerCase().replace(/[^a-z]/g,''));
  function bestColumn(aliases) {
    const candidates = headers.map((name,index)=>({name,index})).filter(c=>aliases.includes(c.name));
    for (const c of candidates) c.filled = rows.slice(1).filter(row=>row[c.index]?.trim()).length;
    candidates.sort((a,b)=>b.filled-a.filled || aliases.indexOf(a.name)-aliases.indexOf(b.name));
    return candidates[0]?.index ?? -1;
  }
  const artist = bestColumn(['artist','artists','artistname','artistnames','bandname','band','performer','albumartist','channelname','channel']);
  const song = bestColumn(['song','songname','songtitle','track','trackname','tracktitle','title','videotitle','name']);
  return {rows,artist,song,header:artist>=0 || song>=0};
}

function summarizeLikes(rows, artistColumn, songColumn, header) {
  const unique = new Set(), counts = new Map(), missed = new Set();
  let skipped = 0, duplicates = 0, matched = 0;
  const normalize = value => value?.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
  for (const row of rows.slice(Number(header))) {
    const artist = normalize(row[artistColumn])?.replace(/ - topic$/,'');
    const song = normalize(row[songColumn]);
    if (!artist || !song || row.length !== rows[0].length) { skipped++; continue; }
    const credit = [...new Set(artist.split(/\s*·\s*/))].join(' · ');
    const key = JSON.stringify([credit,song]);
    if (unique.has(key)) { duplicates++; continue; }
    unique.add(key);
    const names = Object.hasOwn(seedDirectory,credit) ? [credit] : credit.split(/\s+(?:feat\.?|ft\.?|featuring|&|x)\s+|\s*[;,·]\s*/);
    const known = [...new Set(names.filter(name=>Object.hasOwn(seedDirectory,name)))];
    if (!known.length) { missed.add(artist); continue; }
    matched++;
    for (const name of known) counts.set(name,(counts.get(name)||0)+1/known.length);
  }
  const weights = new Map();
  for (const [name,count] of counts) {
    const tags = seedDirectory[name];
    for (const tag of tags) weights.set(tag,(weights.get(tag)||0)+count/tags.length);
  }
  const strongest = entries => [...entries].sort((a,b)=>b[1]-a[1]);
  return {songs:unique.size,matched,artists:counts.size,duplicates,skipped,
    top:strongest(counts).slice(0,6).map(([name])=>name),
    tags:strongest(weights).slice(0,60),unmatched:[...missed].slice(0,8)};
}

let pendingLikes = null;
let affinity = new Map();
function indexAffinity() {
  affinity = new Map();
  if (!state.likes?.tags.length) return;
  const weights = new Map(state.likes.tags);
  const peak = state.likes.tags[0][1];
  for (const release of catalog) {
    const shared = release.tags.filter(tag=>weights.has(tag)).sort((a,b)=>weights.get(b)-weights.get(a));
    if (!shared.length) continue;
    const strength = weights.get(shared[0])/peak;
    const extra = shared.length>1 ? weights.get(shared[1])/peak : 0;
    affinity.set(release.id,{tags:shared.slice(0,3),fit:Math.min(100,Math.round(90*Math.sqrt(strength)+20*extra))});
  }
}

function likesPanel() {
  const p = state.likes;
  if (view === 'discover') {
    if (!p) return '<a class="import-link" href="#taste">Import listening history ↗</a>';
    return `<div class="mix"><label for="likes-mix">Listening history <output>${state.mix}%</output></label>
      <input type="range" id="likes-mix" min="0" max="100" value="${state.mix}" name="likesMix">
      <a href="#taste">${p.matched.toLocaleString()} matched likes · Manage</a></div>`;
  }
  return `<section class="likes-panel"><div class="results-head"><h2>Listening history</h2>
    <button class="button" type="button" id="choose-likes">${p?'Replace likes':'Import CSV'}</button></div>
    <input type="file" id="likes-file" accept=".csv,.tsv,text/csv" hidden>
    <p class="subtext">Choose a CSV with artist and song names. Each distinct song adds weight to its artist’s genres. The file stays on this device.</p>
    ${p ? `<div class="profile-summary">${profileText(p)}<div class="profile-actions"><a class="action" href="#discover">Tune recommendations →</a><button class="link" id="remove-likes">Remove profile</button></div></div>` : ''}
    <div id="preview-likes" aria-live="polite"></div></section>`;
}

function profileText(p) {
  return `<p><strong>${p.matched.toLocaleString()} of ${p.songs.toLocaleString()} unique songs matched</strong> across ${p.artists.toLocaleString()} artists.</p>
    ${p.top.length?`<p class="subtext">Top artists · ${escapeText(p.top.join(' / '))}</p><p class="subtext">Top genres · ${escapeText(p.tags.slice(0,6).map(([tag])=>tag).join(' / '))}</p>`:''}
    <p class="subtext">${p.duplicates} duplicate rows · ${p.skipped} incomplete or malformed rows</p>
    ${p.unmatched?.length?`<details class="guide"><summary>Unmatched artist examples</summary><p>${escapeText(p.unmatched.join(' / '))}</p></details>`:''}`;
}

function bindLikes() {
  const choose = byId('choose-likes'), input = byId('likes-file'), preview = byId('preview-likes');
  choose.onclick = ()=>input.click();
  if (state.likes) byId('remove-likes').onclick = ()=>{
    if (confirm('Remove the imported listening profile from this browser?')) applyLikes(null);
  };
  input.onchange = async ()=>{
    const file = input.files[0];
    if (!file) return;
    preview.onchange = null;
    input.value = '';
    preview.textContent = 'Reading likes…';
    pendingLikes = null;
    choose.disabled = true;
    try {
      if (file.size>15*1024*1024) throw Error('Choose a file smaller than 15 MB.');
      const data = parseLikes(await file.text());
      if (!preview.isConnected) return;
      pendingLikes = data;
      previewColumns();
    } catch(error) { preview.textContent = error.message; }
    finally { choose.disabled = false; }
  };
  if (pendingLikes) previewColumns();
}

function previewColumns() {
  const data = pendingLikes, box = byId('preview-likes');
  const options = selected => '<option value="-1">Choose column</option>'+data.rows[0].map((value,i)=>
    `<option value="${i}" ${selected===i?'selected':''}>${i+1} · ${escapeText(value.slice(0,65))}</option>`).join('');
  box.innerHTML = `<div class="mapping"><label>Artist<select id="artist-column">${options(data.artist)}</select></label>
    <label>Song<select id="song-column">${options(data.song)}</select></label>
    <label><input type="checkbox" id="has-header" ${data.header?'checked':''}> First row is a header</label></div>
    <div id="like-summary"></div><div class="profile-actions"><button id="apply-likes" class="button">${state.likes?'Replace profile':'Use these likes'}</button><button class="link" id="cancel-likes">Cancel</button></div>`;
  const apply = byId('apply-likes');
  function preview() {
    data.artist = Number(byId('artist-column').value);
    data.song = Number(byId('song-column').value);
    data.header = byId('has-header').checked;
    const summary = byId('like-summary');
    apply.disabled = true;
    apply.onclick = null;
    if (data.artist<0 || data.song<0 || data.artist===data.song) {
      summary.textContent = 'Select two different columns for artist and song.';
      return;
    }
    const result = summarizeLikes(data.rows,data.artist,data.song,data.header);
    summary.innerHTML = profileText(result);
    if (!result.matched) {
      summary.append('No artists matched. Check the columns and artist spelling.');
      return;
    }
    apply.disabled = false;
    apply.onclick = ()=>applyLikes(result);
  }
  box.onchange = preview;
  byId('cancel-likes').onclick = ()=>{pendingLikes=null;box.onchange=null;box.replaceChildren();};
  preview();
}

function applyLikes(profile) {
  if (profile) delete profile.unmatched;
  state.likes = profile;
  state.mix = profile ? 60 : 0;
  pendingLikes = null;
  state.sort = 'recommended';
  indexAffinity();
  const saved = persist();
  updateDesk();
  announce(saved ? (profile?'Listening profile applied.':'Listening profile removed.') : 'Browser storage unavailable. Changes apply to this session.');
}
