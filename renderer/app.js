'use strict';
{
/* ---------- helpers ---------- */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('lumen.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('lumen.' + k, JSON.stringify(v)); } catch {} if (k !== 'ytc' && window.lumen && window.lumen.saveData) window.lumen.saveData(k, v); }
};
const L = window.lumen || { openService: (u) => window.open(u, '_blank'), openExternal: (u) => window.open(u, '_blank'), download: (u) => { window.open(u, '_blank'); return true; }, showFile() {}, onDownload() {} };
const one = (v) => Array.isArray(v) ? v[0] : v;
const plain = (h) => { const d = new DOMParser().parseFromString(String(h || ''), 'text/html'); return (d.body.textContent || '').replace(/\s+/g, ' ').trim(); };
const short = (s, n) => s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s;
const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const hue = (k) => { let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const bytes = (n) => n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : (n / 1e6).toFixed(0) + ' MB';

const I = {
  play: '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',
  pause: '<svg class="i" viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" stroke-width="3"/></svg>',
  playI: '<svg class="i" viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z" fill="currentColor"/></svg>',
  dl: '<svg class="i" viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  plus: '<svg class="i" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg class="i" viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
  more: '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>',
  ext: '<svg class="i" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  l: '<svg class="i" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  r: '<svg class="i" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  x: '<svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'
};

/* ---------- state ---------- */
const REGIONS = [['BA', 'Bosnia and Herzegovina'], ['HR', 'Croatia'], ['RS', 'Serbia'], ['DE', 'Germany'], ['AT', 'Austria'], ['GB', 'United Kingdom'], ['US', 'United States']];
// Streaming services: you sign in on the service's own page, inside a Lumen window. Lumen never sees your password.
const SERVICES = [
  { n: 'Netflix', home: 'https://www.netflix.com/login', search: 'https://www.netflix.com/search?q=', m: ['Netflix'] },
  { n: 'HBO Max', home: 'https://play.hbomax.com/', search: 'https://play.hbomax.com/search?q=', m: ['HBO Max', 'Max'] },
  { n: 'Prime Video', home: 'https://www.primevideo.com/', search: 'https://www.primevideo.com/search?phrase=', m: ['Amazon Prime Video', 'Prime Video'] },
  { n: 'Disney+', home: 'https://www.disneyplus.com/login', search: 'https://www.disneyplus.com/search?q=', m: ['Disney Plus', 'Disney+'] },
  { n: 'National Geographic', home: 'https://www.disneyplus.com/search?q=National%20Geographic', search: 'https://www.disneyplus.com/search?q=', m: ['National Geographic'], note: 'Streams on Disney+' },
  { n: 'Apple TV', home: 'https://tv.apple.com/', search: 'https://tv.apple.com/search?term=', m: ['Apple TV'] },
  { n: 'SkyShowtime', home: 'https://www.skyshowtime.com/', search: '', m: ['SkyShowtime'] },
  { n: 'Pluto TV', home: 'https://pluto.tv/', search: '', m: ['Pluto TV'], free: 1 },
  { n: 'Tubi', home: 'https://tubitv.com/', search: 'https://tubitv.com/search/', m: ['Tubi'], free: 1 },
  { n: 'Plex', home: 'https://watch.plex.tv/', search: 'https://watch.plex.tv/search?q=', m: ['Plex'], free: 1 },
  { n: 'Fandango at Home', home: 'https://athome.fandango.com/', search: 'https://athome.fandango.com/content/browse/search?searchString=', m: ['Fandango At Home', 'Fandango at Home', 'Vudu'], free: 1 },
  { n: 'Rakuten TV', home: 'https://www.rakuten.tv/', search: '', m: ['Rakuten TV'], free: 1 },
  { n: 'YouTube', home: 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https://www.youtube.com/', note: 'Sign in with YouTube Premium for no ads in Lumen', search: 'https://www.youtube.com/results?search_query=', m: ['YouTube'], free: 1 }
];
const svcOf = (providerName) => SERVICES.find((v) => v.m.some((m) => providerName === m || providerName.startsWith(m + ' ')));
const mySvc = (providerName) => { const v = svcOf(providerName); return !!v && S.serv.includes(v.n); };
const S = {
  cat: 'all', q: '', hero: 0, heroPool: [],
  user: store.get('user', null),
  wl: store.get('wl', {}),          // key -> item snapshot
  prog: store.get('prog', {}),      // key -> {p, t, ep, at, item}
  serv: store.get('serv2', ['Netflix', 'HBO Max', 'Pluto TV', 'YouTube']),
  region: store.get('region', 'BA'),
  keys: store.get('keys', { tmdb: '', yt: '' }),
  dl: store.get('dl', {})           // url -> {name, state, received, total, path}
};
const ITEMS = new Map(); // key -> item
const keep = (x) => { ITEMS.set(x.key, x); return x; };
const snap = (x) => ({ svc: x.svc, tmType: x.tmType, key: x.key, t: x.t, y: x.y, k: x.k, src: x.src, lic: x.lic, cover: x.cover, back: x.back, d: short(x.d || '', 300), g: x.g, play: x.play, out: x.out, tm: x.tm, ia: x.ia });

/* ---------- sources ---------- */
const IA = 'https://archive.org';
const LEGAL = 'collection:(feature_films OR classic_tv OR librivoxaudio OR nasa OR prelinger OR silent_films OR animationandcartoons OR opencourseware)';
const Q = {
  movies: 'collection:feature_films AND mediatype:movies',
  scifi: 'collection:feature_films AND mediatype:movies AND subject:(sci-fi OR "science fiction" OR horror)',
  noir: 'collection:feature_films AND mediatype:movies AND subject:(noir OR mystery OR crime)',
  comedy: 'collection:feature_films AND mediatype:movies AND subject:comedy',
  silent: 'collection:silent_films AND mediatype:movies',
  cartoons: 'collection:animationandcartoons AND mediatype:movies',
  tv: 'collection:classic_tv AND mediatype:movies',
  docs: 'mediatype:movies AND (collection:nasa OR collection:prelinger OR subject:documentary) AND ' + LEGAL,
  lectures: 'mediatype:movies AND (collection:opencourseware OR subject:(lecture OR lectures))',
  books: 'collection:librivoxaudio'
};
const licName = (u) => {
  u = String(u || '').toLowerCase();
  if (!u) return 'Free on Internet Archive';
  if (u.includes('publicdomain')) return 'Public domain';
  const m = u.match(/licenses\/([a-z-]+)\/([\d.]+)/);
  return m ? 'CC ' + m[1].toUpperCase() + ' ' + m[2] : 'See licence';
};
const tidyG = (subj) => {
  const list = [].concat(subj || []).flatMap((s) => String(s).split(/[;,]/)).map((s) => s.trim()).filter((s) => s && s.length < 18 && !/^\d+$/.test(s));
  return [...new Set(list.map((s) => s[0].toUpperCase() + s.slice(1).toLowerCase()))].slice(0, 2);
};
function iaItem(doc, k) {
  const id = doc.identifier;
  if (ITEMS.has('ia:' + id)) return ITEMS.get('ia:' + id);
  if (one(doc.mediatype) === 'audio') k = 'listen'; else if (k === 'listen') k = 'movie';
  return keep({
    key: 'ia:' + id, ia: id, k,
    t: plain(one(doc.title)) || id, y: one(doc.year) || '',
    d: plain(one(doc.description)), g: tidyG(doc.subject).length ? tidyG(doc.subject) : [k === 'listen' ? 'Audiobook' : k === 'tv' ? 'Classic TV' : 'Film'],
    src: k === 'listen' ? 'LibriVox' : 'Internet Archive', lic: licName(one(doc.licenseurl)),
    len: one(doc.runtime) || '', cover: `${IA}/services/img/${encodeURIComponent(id)}`,
    play: { type: k === 'listen' ? 'ia-audio' : 'ia-video' }, tor: 1
  });
}
async function getJSON(url, opt) {
  const r = await fetch(url, opt);
  if (!r.ok) throw new Error(r.status + ' ' + r.statusText);
  return r.json();
}
async function iaSearch(q, k, rows = 24, sort = 'downloads desc') {
  const u = new URL(IA + '/advancedsearch.php');
  u.searchParams.set('q', q);
  ['identifier', 'title', 'year', 'description', 'subject', 'licenseurl', 'runtime', 'mediatype'].forEach((f) => u.searchParams.append('fl[]', f));
  u.searchParams.append('sort[]', sort);
  u.searchParams.set('rows', rows);
  u.searchParams.set('output', 'json');
  const j = await getJSON(u);
  return j.response.docs.map((d) => iaItem(d, k));
}
const META = new Map();
async function iaMeta(id) {
  if (!META.has(id)) META.set(id, getJSON(`${IA}/metadata/${encodeURIComponent(id)}`).catch((e) => { META.delete(id); throw e; }));
  return META.get(id);
}
const fileUrl = (id, name) => `${IA}/download/${encodeURIComponent(id)}/${name.split('/').map(encodeURIComponent).join('/')}`;
function pickVideos(files) {
  const mp4 = files.filter((f) => /\.mp4$/i.test(f.name));
  for (const re of [/^h\.264$/i, /h\.264/i, /mpeg4/i]) { const m = mp4.filter((f) => re.test(f.format || '')); if (m.length) return m.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); }
  return mp4;
}
function pickAudio(files) {
  const mp3 = files.filter((f) => /\.mp3$/i.test(f.name));
  for (const re of [/64kbps/i, /vbr/i, /mp3/i]) { const m = mp3.filter((f) => re.test(f.format || '')); if (m.length) return m.sort((a, b) => (+a.track || 0) - (+b.track || 0) || a.name.localeCompare(b.name, undefined, { numeric: true })); }
  return mp3;
}
const pickSubs = (files) => files.find((f) => /\.(srt|vtt)$/i.test(f.name) && /en|eng|english/i.test(f.name)) || files.find((f) => /\.(srt|vtt)$/i.test(f.name));
const epName = (f, i) => plain(f.title) || f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s*512kb\s*/i, '') || 'Part ' + (i + 1);

/* YouTube official channels (needs a free YouTube Data API key) */
const CHANNELS = [['MIT OpenCourseWare', 'UCEBb1b_L6zDS3xTUrIALZOw'], ['Khan Academy', 'UC4a-Gbdw7vOaccHmFo40b9g'], ['CrashCourse', 'UCX6b17PVsYBQ0ip5gyeme-Q'], ['NASA', 'UCLA_DiR1FfKNvjuUpBHmylQ']];
const DOC_CHANNELS = [['DW Documentary', 'UCW39zufHfsuGgpLviKh297Q'], ['TED', 'UCAuUUnT6oDeKwE6v1NGQxug'], ['Kurzgesagt', 'UCsXVk37bltHxD1rDPwtNM8Q']];
async function ytUploads(chId, max = 12) {
  const u = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=${max}&playlistId=UU${chId.slice(2)}&key=${encodeURIComponent(S.keys.yt)}`;
  const j = await getJSON(u);
  return j.items.map((it) => it.snippet).filter((s) => s.resourceId && s.thumbnails && s.title !== 'Private video' && s.title !== 'Deleted video').map((s) => keep({
    key: 'yt:' + s.resourceId.videoId, k: 'learn', t: s.title, y: (s.publishedAt || '').slice(0, 4), d: s.description || '',
    g: [s.channelTitle], src: 'YouTube · ' + s.channelTitle, lic: 'Official channel',
    cover: (s.thumbnails.high || s.thumbnails.medium || s.thumbnails.default).url, wideCover: 1,
    play: { type: 'yt', id: s.resourceId.videoId }
  }));
}

const ytCache = (url) => { const c = store.get('ytc', {}); const e = c[url]; return e && Date.now() - e.at < 12 * 3600e3 ? e.v : null; };
const ytPut = (url, v) => { const c = store.get('ytc', {}); c[url] = { at: Date.now(), v }; const ks = Object.keys(c); if (ks.length > 40) ks.sort((a, b) => c[a].at - c[b].at).slice(0, ks.length - 40).forEach((k) => delete c[k]); store.set('ytc', c); };
const ytItem = (id, s, k = 'learn') => keep({
  key: 'yt:' + id, k, t: plain(s.title), y: (s.publishedAt || '').slice(0, 4), d: plain(s.description || ''),
  g: [s.channelTitle], src: 'YouTube · ' + s.channelTitle, lic: 'YouTube', cover: ((s.thumbnails || {}).high || (s.thumbnails || {}).medium || {}).url || '', wideCover: 1,
  play: { type: 'yt', id }
});
async function ytGet(url) {
  const hit = ytCache(url); if (hit) return hit;
  const j = await getJSON(url + '&key=' + encodeURIComponent(S.keys.yt));
  ytPut(url, j); return j;
}
// Long, embeddable videos from the last two years
async function ytSearch(q, k = 'doc', { max = 16, recent = true, long = true } = {}) {
  const after = new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10) + 'T00:00:00Z';
  const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&videoSyndicated=true&safeSearch=moderate&relevanceLanguage=en&maxResults=${max}&q=${encodeURIComponent(q)}${long ? '&videoDuration=long' : ''}${recent ? '&publishedAfter=' + after : ''}`;
  const j = await ytGet(url);
  return (j.items || []).filter((i) => i.id && i.id.videoId).map((i) => ytItem(i.id.videoId, i.snippet, k));
}
async function ytTrending(k = 'learn') {
  const j = await ytGet(`https://www.googleapis.com/youtube/v3/videos?part=snippet&chart=mostPopular&maxResults=24&regionCode=${S.region}`);
  return (j.items || []).map((i) => ytItem(i.id, i.snippet, k));
}
// Official channels that post full-length films and documentaries (licensed by the rights holders)
const FILM_CHANNELS = ['FilmRise Movies', 'Popcornflix', 'Paramount Movies', 'Movie Central', 'Timeless Classic Movies'];
const DOCU_CHANNELS = ['National Geographic', 'DW Documentary', 'Free Documentary', 'Free Documentary - History', 'Real Stories', 'Timeline - World History Documentaries'];
async function ytChannelId(name) {
  const ids = store.get('ytch', {});
  if (ids[name]) return ids[name];
  const j = await ytGet(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&maxResults=1&q=${encodeURIComponent(name)}`);
  const id = j.items && j.items[0] && j.items[0].snippet.channelId;
  if (id) { ids[name] = id; store.set('ytch', ids); }
  return id;
}
const isoMin = (d) => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?/.exec(d || '') || []; return (+m[1] || 0) * 60 + (+m[2] || 0); };
// Latest uploads of a channel that are long enough to be a full film or documentary and allowed to play in other apps
async function ytChannelLong(name, k, minMinutes, max = 30) {
  const id = await ytChannelId(name); if (!id) return [];
  const pl = await ytGet(`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=${max}&playlistId=UU${id.slice(2)}`);
  const items = (pl.items || []).map((i) => i.snippet).filter((sn) => sn.resourceId && sn.title !== 'Private video' && sn.title !== 'Deleted video');
  if (!items.length) return [];
  const v = await ytGet(`https://www.googleapis.com/youtube/v3/videos?part=contentDetails,status&id=${items.map((sn) => sn.resourceId.videoId).join(',')}`);
  const ok = new Map((v.items || []).filter((x) => x.status.embeddable && isoMin(x.contentDetails.duration) >= minMinutes).map((x) => [x.id, isoMin(x.contentDetails.duration)]));
  return items.filter((sn) => ok.has(sn.resourceId.videoId)).map((sn) => { const x = ytItem(sn.resourceId.videoId, sn, k); x.len = Math.floor(ok.get(sn.resourceId.videoId) / 60) + 'h ' + (ok.get(sn.resourceId.videoId) % 60) + 'm'; x.lic = 'Official channel · free'; return x; });
}
const mixNewest = (lists) => lists.flat().sort((a, b) => String(b.y).localeCompare(String(a.y)));
const ytFilms = async () => mixNewest(await Promise.all(FILM_CHANNELS.map((n) => ytChannelLong(n, 'movie', 60, 25).catch(() => []))));
const ytDocs = async () => mixNewest(await Promise.all(DOCU_CHANNELS.map((n) => ytChannelLong(n, 'doc', 25, 20).catch(() => []))));

const DOC_TOPICS = [
  ['Space', 'Planets, black holes and missions', 'space universe full documentary'],
  ['World War II', 'Battles, leaders and the home front', 'world war 2 full documentary'],
  ['Mythology', 'Gods, heroes and legends', 'mythology documentary gods legends'],
  ['History', 'Ancient worlds to modern times', 'history full documentary ancient civilizations'],
  ['History of art', 'Painters, movements and masterpieces', 'art history documentary painters']
];

/* TMDB: blockbusters, posters, trailers and where to watch (needs a free TMDB key) */
const TMDB = 'https://api.themoviedb.org/3';
const tmOpt = () => S.keys.tmdb.startsWith('eyJ') ? { headers: { Authorization: 'Bearer ' + S.keys.tmdb } } : undefined;
const tmUrl = (p, params = '') => `${TMDB}${p}?language=en-US${params}${S.keys.tmdb.startsWith('eyJ') ? '' : '&api_key=' + encodeURIComponent(S.keys.tmdb)}`;
let GENRES = null;
async function tmGenres() {
  if (!GENRES) { const [a, b] = await Promise.all([getJSON(tmUrl('/genre/movie/list'), tmOpt()), getJSON(tmUrl('/genre/tv/list'), tmOpt())]); GENRES = Object.fromEntries([...a.genres, ...b.genres].map((g) => [g.id, g.name])); }
  return GENRES;
}
const PROV = {};
async function myProviderIds(type) {
  const k = type + S.region;
  if (!PROV[k]) PROV[k] = getJSON(tmUrl(`/watch/providers/${type}`, '&watch_region=' + S.region), tmOpt()).then((j) => j.results || []);
  const list = await PROV[k];
  return list.filter((p) => mySvc(p.provider_name)).map((p) => p.provider_id);
}
async function tmList(path, params = '', type = path.includes('/tv') ? 'tv' : 'movie') {
  const [j, G] = await Promise.all([getJSON(tmUrl(path, params), tmOpt()), tmGenres()]);
  return j.results.filter((m) => m.poster_path).map((m) => keep({
    key: 'tmdb:' + type + ':' + m.id, tm: m.id, tmType: type, k: type === 'tv' ? 'tv' : 'block', t: m.title || m.name, y: (m.release_date || m.first_air_date || '').slice(0, 4), d: m.overview || '',
    g: (m.genre_ids || []).map((g) => G[g]).filter(Boolean).slice(0, 2), src: 'TMDB', lic: 'Opens in your service', out: 1,
    cover: 'https://image.tmdb.org/t/p/w342' + m.poster_path, back: m.backdrop_path ? 'https://image.tmdb.org/t/p/w1280' + m.backdrop_path : '',
    play: { type: 'trailer' }
  }));
}

/* Radio Browser: live public radio */
async function radioTop(n = 20) {
  const j = await getJSON(`https://de1.api.radio-browser.info/json/stations/topclick/${n}?hidebroken=true`);
  return j.filter((s) => /^https?:/.test(s.url_resolved || '')).map((s) => keep({
    key: 'radio:' + s.stationuuid, k: 'listen', t: s.name.trim(), y: '', d: s.tags ? 'Tags: ' + s.tags.split(',').slice(0, 6).join(', ') : 'Live radio',
    g: ['Live radio'], src: 'Radio Browser · ' + (s.countrycode || 'World'), lic: 'Live stream', cover: s.favicon || '', live: 1,
    play: { type: 'radio', url: s.url_resolved }
  }));
}

/* ---------- rendering ---------- */
const kindName = { movie: 'Films', tv: 'Series', doc: 'Documentaries', learn: 'Learn', listen: 'Listen', block: 'Blockbusters' };
const CATS = [['all', 'All'], ['movie', 'Movies'], ['tv', 'TV shows'], ['doc', 'Documentaries'], ['youtube', 'YouTube'], ['block', 'Blockbusters'], ['learn', 'Learn'], ['listen', 'Listen']];
const ph = (x) => `<span class="ph" style="background:linear-gradient(160deg,hsl(${hue(x.key)} 35% 26%),hsl(${(hue(x.key) + 40) % 360} 40% 10%))">${esc(short(x.t, 40))}</span>`;
// Where a title opens on a service: its search page for the title (the service's own page for it, when known)
const svcUrl = (x, name) => { const v = SERVICES.find((s2) => s2.n === name); return v ? (v.search ? v.search + encodeURIComponent(x.t) : v.home) : ''; };
function watchDirect(x) {
  const u = svcUrl(x, x.svc); if (!u) return false;
  addHistory(x); openSvc(u, x.t + ' · ' + x.svc); return true;
}
function addHistory(x) { if (!S.prog[x.key]) { S.prog[x.key] = { p: 0.02, t: 0, ep: 0, epName: x.svc ? 'On ' + x.svc : '', at: Date.now(), item: snap(x) }; } else S.prog[x.key].at = Date.now(); store.set('prog', S.prog); renderSide(); }
const cv = (x) => ph(x) + (x.cover ? `<img class="cv" src="${esc(x.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '');
const card = (x) => `<button class="card" data-open="${esc(x.key)}" aria-label="${esc(x.t)}">${cv(x)}${x.svc ? `<span class="out">${esc(x.svc)}</span>` : x.out ? '<span class="out">Opens in your service</span>' : `<span class="src">${esc(x.src.split(' · ')[0])}</span>`}<span class="cl"><small>${esc([x.g && x.g[0], x.y].filter(Boolean).join(' · '))}</small><b>${esc(short(x.t, 48))}</b></span><span class="play">${I.play}</span></button>`;
const skelRow = (n = 6) => `<div class="strip">${'<span class="skel"></span>'.repeat(n)}</div>`;

function renderPills() { $('pills').innerHTML = CATS.map(([k, n]) => `<button data-cat="${k}" aria-pressed="${S.cat === k}">${n}</button>`).join(''); }
function renderUser() { const u = S.user; $('uname').textContent = u ? u.name : 'Guest'; $('umail').textContent = u ? u.email : 'Sign in to sync'; $('ava').textContent = (u ? u.name : 'G')[0].toUpperCase(); }

function renderWlSide() {
  const xs = Object.values(S.wl).slice(-5).reverse(); xs.forEach((x) => keep(Object.assign({}, x)));
  $('wlSide').innerHTML = xs.length ? xs.map((x) => `<button class="cw" data-open="${esc(x.key)}"><span class="th">${cv(x)}</span><span><b>${esc(x.t)}</b><small>${esc([x.g && x.g[0], x.y].filter(Boolean).join(' · ') || x.src)}</small></span><span class="pb">${I.play}</span></button>`).join('') : '<p class="empty">Press + on any title to save it here.</p>';
}
async function renderSide() {
  renderWlSide();
  const list = Object.values(S.prog).filter((p) => p.item && p.p > 0.01 && p.p < 0.97).sort((a, b) => b.at - a.at).slice(0, 4);
  list.forEach((p) => keep(Object.assign({}, p.item)));
  $('cwCount').textContent = list.length ? list.length + ' in progress' : '';
  $('cw').innerHTML = list.length ? list.map((p) => `<button class="cw" data-resume="${esc(p.item.key)}"><span class="th">${cv(p.item)}</span><span><b>${esc(p.item.t)}</b><small>${esc(p.epName ? short(p.epName, 22) + ' · ' : '')}${Math.round(p.p * 100)}%</small><i><u style="width:${(p.p * 100).toFixed(0)}%"></u></i></span><span class="pb">${I.play}</span></button>`).join('') : '<p class="empty">Nothing in progress yet. Start any title and it shows here.</p>';
  if (!$('newEps').dataset.done) {
    $('newEps').innerHTML = '<span class="skel" style="display:block;height:118px;aspect-ratio:auto;margin-top:10px"></span>';
    try {
      const xs = await iaSearch(Q.tv, 'tv', 2, 'addeddate desc');
      $('newEps').innerHTML = xs.map((x) => `<button class="ep" data-open="${esc(x.key)}">${cv(x)}<span class="lab">${esc(short(x.t, 40))}<small>${esc(x.y || 'Classic TV')}</small></span><span class="play">${I.play}</span></button>`).join('');
      $('newEps').dataset.done = '1';
    } catch { $('newEps').innerHTML = '<p class="empty">Couldn’t reach Internet Archive.</p>'; }
  }
}

function heroHTML() {
  const pool = S.heroPool;
  if (!pool.length) return '<section class="hero skel"></section>';
  S.hero = (S.hero + pool.length) % pool.length;
  const x = pool[S.hero], inWl = !!S.wl[x.key];
  const bg = x.back ? `<img class="bgimg wide" src="${esc(x.back)}" alt="">` : `<img class="bgimg" src="${esc(x.cover)}" alt=""><img class="poster" src="${esc(x.cover)}" alt="">`;
  return `<section class="hero">${ph(x)}${bg}<div class="shade"></div><span class="tag">Trending in ${esc(kindName[x.k])}</span><div class="dots">${pool.map((p, i) => `<i class="${i === S.hero ? 'on' : ''}"></i>`).join('')}</div>
  <div class="txt"><div class="chips">${(x.g || []).map((g) => `<span class="chip">${esc(g)}</span>`).join('')}<span class="chip lic">${esc(x.lic)}</span></div><h1>${esc(short(x.t, 60))}</h1><p>${esc(short(x.d || '', 200))}</p>
  <div class="acts">${x.out ? `<button class="btn w" data-open="${esc(x.key)}">${I.ext} Where to watch</button>` : `<button class="btn w" data-play="${esc(x.key)}">${I.playI} Watch</button>`}${x.ia ? `<button class="btn" data-open="${esc(x.key)}">${I.dl} Download</button>` : ''}<button class="btn round" data-wl="${esc(x.key)}" aria-label="${inWl ? 'Remove from' : 'Add to'} watchlist">${inWl ? I.check : I.plus}</button><button class="btn round" data-open="${esc(x.key)}" aria-label="More">${I.more}</button></div></div>
  <div class="arrows"><button data-hero="-1" aria-label="Previous">${I.l}</button><button data-hero="1" aria-label="Next">${I.r}</button></div></section>`;
}
function drawHero() { const h = $('heroSlot'); if (h) h.innerHTML = heroHTML(); }

// A row is drawn as a skeleton at once, then filled when its source answers.
let renderToken = 0;
function row(title, sub, loader, opts = {}) {
  const id = 'r' + Math.random().toString(36).slice(2, 8), tok = renderToken;
  const html = `<section class="row" id="${id}"><div class="rh"><h2>${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}</h2>${opts.more ? `<button class="see" data-cat="${opts.more}">See all</button>` : ''}</div>${opts.grid ? `<div class="gridc">${'<span class="skel" style="flex:none;width:100%"></span>'.repeat(8)}</div>` : skelRow()}</section>`;
  queueMicrotask(async () => {
    try {
      const xs = await loader();
      if (tok !== renderToken || !$(id)) return;
      const body = xs.length ? (opts.grid ? `<div class="gridc">${xs.map(card).join('')}</div>` : `<div class="strip">${xs.map(card).join('')}</div>`) : '<div class="msg">No titles found.</div>';
      $(id).querySelector('.strip,.gridc').outerHTML = body;
      if (opts.hero && !S.heroPool.length && xs.length) { S.heroPool = xs.slice(0, 6); S.hero = 0; drawHero(); }
    } catch (e) {
      if (tok !== renderToken || !$(id)) return;
      if (opts.hero && !S.heroPool.length && $('heroSlot')) $('heroSlot').innerHTML = '';
      if (opts.hideIfMissing && /isn’t available/.test(e.message)) { $(id).remove(); return; }
      const need = e.message === 'nosvc' ? '<span>Choose your streaming services in Settings to see what’s new on them.</span><a class="btn" href="#preferences">Open settings</a>' : opts.needs ? `<span>${esc(opts.needs)}</span><a class="btn" href="#preferences">Open settings</a>` : (/isn’t available/.test(e.message) ? `<span>${esc(e.message)}.</span><a class="btn" href="#preferences">Settings</a>` : `<span>Couldn’t load this row (${esc(e.message)}). Check your connection.</span><button class="btn" data-retry>Retry</button>`);
      $(id).querySelector('.strip,.gridc').outerHTML = `<div class="msg">${need}</div>`;
    }
  });
  return html;
}
const tmdbRow = (title, sub, path, params, opts = {}) => S.keys.tmdb ? row(title, sub, () => tmList(path, params), opts) : `<section class="row"><div class="rh"><h2>${esc(title)}</h2></div><div class="msg"><span>Add a free TMDB key in Settings to browse blockbusters with real posters, trailers and where each one streams in your country.</span><a class="btn" href="#preferences">Open settings</a></div></section>`;
// Newer films that are free to watch legally (Tubi, Pluto TV, Plex, Roku Channel, free YouTube films and more), per country
const freeNow = () => `&watch_region=${S.region}&with_watch_monetization_types=free%7Cads&sort_by=popularity.desc&primary_release_date.gte=2005-01-01&vote_count.gte=50`;
const freeRow = (opts = {}) => tmdbRow('Newer films, free to watch', 'Free with ads on Tubi, Pluto TV, Plex and others in your country', '/discover/movie', freeNow(), opts);
const docYtRow = (opts = {}) => S.keys.yt ? row('New documentaries', 'DW Documentary, TED and Kurzgesagt', async () => (await Promise.all(DOC_CHANNELS.map(([, c]) => ytUploads(c, 8).catch(() => [])))).flat().map((x) => { x.k = 'doc'; return x; }), opts) : '';
const ytRow = (opts = {}) => S.keys.yt ? row('Lectures and explainers', 'Official YouTube channels', async () => (await Promise.all(CHANNELS.map(([, c]) => ytUploads(c, 6).catch(() => [])))).flat(), opts) : `<section class="row"><div class="rh"><h2>Lectures and explainers</h2></div><div class="msg"><span>Add a free YouTube key in Settings to add MIT OpenCourseWare, Khan Academy, CrashCourse and NASA videos.</span><a class="btn" href="#preferences">Open settings</a></div></section>`;

const dayStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysAgo = (n) => dayStr(new Date(Date.now() - n * 864e5));
const tmdbMsg = (title) => `<section class="row"><div class="rh"><h2>${esc(title)}</h2></div><div class="msg"><span>Add a free TMDB key in Settings to see new films and series with real posters, trailers and where each one streams.</span><a class="btn" href="#preferences">Open settings</a></div></section>`;
const tmdbRowL = (title, sub, loader, opts = {}) => S.keys.tmdb ? row(title, sub, loader, opts) : tmdbMsg(title);
// Titles free on one named service (Plex, Pluto TV, Tubi...) in your country
async function freeOn(name, type) {
  const k = type + S.region;
  if (!PROV[k]) PROV[k] = getJSON(tmUrl(`/watch/providers/${type}`, '&watch_region=' + S.region), tmOpt()).then((j) => j.results || []);
  const v = SERVICES.find((x) => x.n === name);
  const ids = (await PROV[k]).filter((p) => v.m.some((m) => p.provider_name === m || p.provider_name.startsWith(m + ' '))).map((p) => p.provider_id);
  if (!ids.length) throw new Error(name + ' isn’t available in your country. Pick another country in Settings to compare');
  return (await tmList('/discover/' + type, `&watch_region=${S.region}&with_watch_providers=${ids.join('%7C')}&with_watch_monetization_types=free%7Cads%7Cflatrate&sort_by=popularity.desc`, type)).map((x) => { x.svc = name; return x; });
}
// One row per subscription you added (Netflix, HBO Max...): what's on it in your country, newest and most popular first
const rowOnMine = (name, type, o = {}) => tmdbRowL(`${type === 'tv' ? 'Series' : 'Films'} on ${name}`, 'Your account · plays inside Lumen', () => freeOn(name, type), o);
const myPaid = () => S.serv.filter((n) => { const v = SERVICES.find((x) => x.n === n); return v && !v.free; });
const rowFreeOn = (name, type, o = {}) => tmdbRowL(`${type === 'tv' ? 'Series' : 'Films'} free on ${name}`, 'Opens in a ' + name + ' window inside Lumen', () => freeOn(name, type), o);
async function newOnMine(type) {
  const ids = await myProviderIds(type);
  if (!ids.length) throw new Error('nosvc');
  const dk = type === 'tv' ? 'first_air_date' : 'primary_release_date';
  return tmList('/discover/' + type, `&watch_region=${S.region}&with_watch_providers=${ids.join('%7C')}&with_watch_monetization_types=flatrate%7Cfree%7Cads&sort_by=${dk}.desc&${dk}.lte=${dayStr(new Date())}&${dk}.gte=${daysAgo(730)}&vote_count.gte=${type === 'tv' ? 10 : 25}`, type);
}
const freeTv = () => tmList('/discover/tv', `&watch_region=${S.region}&with_watch_monetization_types=free%7Cads&sort_by=popularity.desc&first_air_date.gte=2005-01-01&vote_count.gte=30`, 'tv');
const mineName = () => S.serv.filter((n) => !SERVICES.find((v) => v.n === n)?.free).slice(0, 3).join(', ') || 'your services';
const rowNewFilms = (o = {}) => tmdbRowL('New films on your services', 'Out in the last two years on ' + mineName() + ' and free services', () => newOnMine('movie'), o);
const rowNewSeries = (o = {}) => tmdbRowL('New series on your services', 'Fresh seasons on ' + mineName() + ' and free services', () => newOnMine('tv'), o);
const rowFreeSeries = (o = {}) => tmdbRowL('Series free to watch', 'Free with ads in your country', freeTv, o);
const ytMsg = (title) => `<section class="row"><div class="rh"><h2>${esc(title)}</h2></div><div class="msg"><span>Add a free YouTube key in Settings to see new full-length documentaries about space, World War II, mythology, history and art.</span><a class="btn" href="#preferences">Open settings</a></div></section>`;
const topicRows = (o = {}) => S.keys.yt ? DOC_TOPICS.map(([t, sub, q], i) => row(t, sub + ' · new documentaries', () => ytSearch(q, 'doc'), i === 0 ? o : {})).join('') : ytMsg('New documentaries');

function renderHome() {
  renderToken++;
  const m = $('main');
  if (S.q) {
    const q = S.q.replace(/[^\p{L}\p{N}\s'-]/gu, ' ').trim();
    if (!q) { S.q = ''; return renderHome(); }
    if (S.cat === 'youtube' && S.keys.yt) { m.innerHTML = `<div class="rh"><h2>YouTube results for “${esc(S.q)}”</h2><button class="see" id="clr">Clear</button></div>` + row('Videos', '', () => ytSearch(q, 'learn', { max: 40, recent: false, long: false }), { grid: 1 }); return; }
    let h = `<div class="rh"><h2>Results for “${esc(S.q)}”</h2><button class="see" id="clr">Clear</button></div>`;
    h += row('Films and TV', 'Internet Archive', () => iaSearch(`(${q}) AND mediatype:movies AND ${LEGAL}`, 'movie', 30), { grid: 1 });
    h += row('Audiobooks', 'LibriVox', () => iaSearch(`(${q}) AND ${Q.books}`, 'listen', 12));
    if (S.keys.tmdb) h += row('Films', 'Blockbusters and new releases', () => tmList('/search/movie', '&query=' + encodeURIComponent(q), 'movie'));
    if (S.keys.tmdb) h += row('Series', '', () => tmList('/search/tv', '&query=' + encodeURIComponent(q), 'tv'));
    if (S.keys.yt) h += row('YouTube', 'Full videos, play in Lumen', () => ytSearch(q, 'learn', { max: 24, recent: false, long: false }));
    m.innerHTML = h;
    return;
  }
  S.heroPool = [];
  const c = S.cat;
  let h = (c === 'block' && !S.keys.tmdb) || (c === 'youtube' && !S.keys.yt) ? '' : '<div id="heroSlot">' + heroHTML() + '</div>';
  if (c === 'all') {
    const yt = !!S.keys.yt;
    // Lumen's own player first: full films and documentaries that play right here
    h += yt ? row('Full films', 'Free on official channels · plays in Lumen', ytFilms, { more: 'movie', hero: 1 }) : '';
    h += yt ? row('New documentaries', 'National Geographic, DW, Free Documentary, Real Stories, Timeline · plays in Lumen', ytDocs, { more: 'doc' }) : '';
    h += topicRows();
    h += row('Classic films', 'Full films · plays in Lumen', () => iaSearch(Q.movies, 'movie', 24), { more: 'movie', hero: 1 });
    h += row('Classic TV', 'Full episodes · plays in Lumen', () => iaSearch(Q.tv, 'tv', 18), { more: 'tv' });
    h += row('More documentaries', 'NASA, Prelinger and more · plays in Lumen', () => iaSearch(Q.docs, 'doc', 18), { more: 'doc' });
    // Then your subscriptions and the free streaming services
    h += rowNewFilms({ more: 'block' });
    h += rowNewSeries({ more: 'tv' });
    if (S.keys.tmdb) myPaid().forEach((n) => { h += rowOnMine(n, 'movie', { hideIfMissing: 1 }); h += rowOnMine(n, 'tv', { hideIfMissing: 1 }); });
    h += freeRow({ more: 'movie' });
    h += rowFreeSeries({ more: 'tv' });
    h += S.keys.tmdb ? '<div class="rh" style="margin-top:26px"><h2 style="font-size:24px">Free movies on streaming services</h2></div>' : '';
    if (S.keys.tmdb) ['Plex', 'Pluto TV', 'Tubi', 'YouTube', 'Rakuten TV', 'Fandango at Home'].forEach((n) => { h += rowFreeOn(n, 'movie', { hideIfMissing: 1 }); });
    h += tmdbRow('Blockbusters this week', 'Opens in ' + (S.serv.join(', ') || 'your services'), '/trending/movie/week', '', { more: 'block' });
    h += ytRow();
    h += row('Audiobooks', 'LibriVox', () => iaSearch(Q.books, 'listen', 18), { more: 'listen' });
  } else if (c === 'movie') {
    h += freeRow({ hero: 1 });
    h += S.keys.yt ? row('Full films free on YouTube', 'Official channels · play in Lumen', ytFilms) : '';
    if (S.keys.tmdb) ['Plex', 'Pluto TV', 'Tubi', 'YouTube', 'Rakuten TV', 'Fandango at Home'].forEach((n) => { h += rowFreeOn(n, 'movie', { hideIfMissing: 1 }); });
    h += row('Most watched classics', 'Free full films, play in Lumen', () => iaSearch(Q.movies, 'movie', 30), { hero: 1 });
    h += row('Sci-fi and horror', '', () => iaSearch(Q.scifi, 'movie', 24));
    h += row('Noir, crime and mystery', '', () => iaSearch(Q.noir, 'movie', 24));
    h += row('Comedy', '', () => iaSearch(Q.comedy, 'movie', 24));
    h += row('Silent era', '', () => iaSearch(Q.silent, 'movie', 24));
    h += row('Cartoons', '', () => iaSearch(Q.cartoons, 'movie', 24));
  } else if (c === 'tv') {
    h += rowNewSeries({ hero: 1 });
    h += rowFreeSeries({ hero: 1 });
    if (S.keys.tmdb) ['Plex', 'Pluto TV', 'Tubi'].forEach((n) => { h += rowFreeOn(n, 'tv', { hideIfMissing: 1 }); });
    h += tmdbRowL('Popular series', '', () => tmList('/trending/tv/week', '', 'tv'));
    h += row('Classic TV', 'Full episodes, play in Lumen', () => iaSearch(Q.tv, 'tv', 36), { hero: 1, grid: 1 });
  } else if (c === 'doc') {
    h += S.keys.yt ? row('Full documentaries', 'DW, Free Documentary, Real Stories, Timeline', ytDocs, { hero: 1 }) : '';
    h += topicRows({ hero: 1 });
    h += docYtRow({ hero: 1 });
    h += row('Documentaries', 'Internet Archive', () => iaSearch(Q.docs, 'doc', 48), { hero: 1, grid: 1 });
  } else if (c === 'learn') {
    h += ytRow({ hero: 1 });
    h += row('Lectures', 'Internet Archive', () => iaSearch(Q.lectures, 'learn', 30), { hero: 1, grid: 1 });
  } else if (c === 'listen') {
    h += row('Audiobooks', 'LibriVox', () => iaSearch(Q.books, 'listen', 30), { hero: 1 });
    h += row('Live radio', 'Most played worldwide', () => radioTop(24));
  } else if (c === 'youtube') {
    if (!S.keys.yt) h += ytMsg('YouTube');
    else {
      h += row('Trending on YouTube', 'In your country', () => ytTrending(), { hero: 1 });
      h += topicRows();
      h += row('Lectures and explainers', 'MIT, Khan Academy, CrashCourse, NASA', async () => (await Promise.all(CHANNELS.map(([, ch]) => ytUploads(ch, 6).catch(() => [])))).flat());
      FILM_CHANNELS.forEach((n) => { h += row(n, 'Full films · official channel', () => ytChannelLong(n, 'movie', 60, 30)); });
      DOCU_CHANNELS.forEach((n) => { h += row(n, 'Full documentaries · official channel', () => ytChannelLong(n, 'doc', 25, 30)); });
    }
  } else if (c === 'block') {
    h += rowNewFilms({ hero: 1 });
    h += tmdbRow('Trending this week', 'Opens in your services', '/trending/movie/week', '', { hero: 1 });
    h += tmdbRow('Popular', '', '/movie/popular', '&region=' + S.region, {});
    h += tmdbRow('Top rated', '', '/movie/top_rated', '', {});
  }
  m.innerHTML = h;
}

function renderView() {
  const v = (location.hash || '#home').slice(1);
  document.querySelectorAll('.rail a').forEach((a) => { if (a.dataset.v === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const m = $('main');
  if (v === 'watchlist') {
    renderToken++;
    const xs = Object.values(S.wl); xs.forEach((x) => keep(Object.assign({}, x)));
    const hist = Object.values(S.prog).filter((p) => p.item).sort((a, b) => b.at - a.at).slice(0, 40); hist.forEach((p) => keep(Object.assign({}, p.item)));
    m.innerHTML = `<section><div class="rh"><h2>Your watchlist<small>${xs.length} saved</small></h2></div>${xs.length ? `<div class="gridc">${xs.map(card).join('')}</div>` : '<p class="empty">Press + on any title to save it here.</p>'}</section>
    <section class="row"><div class="rh"><h2>Watch history<small>${hist.length} titles</small></h2>${hist.length ? '<button class="see" id="clrHist">Clear history</button>' : ''}</div>${hist.length ? `<div class="gridc">${hist.map((p) => card(p.item)).join('')}</div>` : '<p class="empty">Titles you play show up here.</p>'}</section>`;
    return;
  }
  if (v === 'downloads') { renderToken++; renderDownloads(); return; }
  if (v === 'profile') { renderToken++; renderProfile(); return; }
  if (v === 'preferences') { renderToken++; renderSettings(); return; }
  renderHome();
}
function renderDownloads() {
  const xs = Object.entries(S.dl).reverse();
  $('main').innerHTML = `<section class="box"><div class="rh"><h2>Downloads<small>Saved to Downloads › Lumen</small></h2></div><p class="empty" style="margin-top:0">Open any Internet Archive or LibriVox title and choose Download for the video file, or Torrent for the official torrent, which opens in your torrent app. Only free and legal items can be downloaded.</p>${xs.length ? `<ul class="lst">${xs.map(([u, d]) => `<li><span>${esc(d.name)}<br><small>${d.state === 'completed' ? 'Done · ' + bytes(d.total || d.received) : d.state === 'progressing' ? bytes(d.received) + (d.total ? ' of ' + bytes(d.total) : '') : esc(d.state)}</small>${d.state === 'progressing' && d.total ? `<span class="dlbar" style="display:block"><u style="width:${(d.received / d.total * 100).toFixed(0)}%"></u></span>` : ''}</span>${d.state === 'completed' ? `<button class="btn" data-show="${esc(u)}">Show in folder</button>` : ''}</li>`).join('')}</ul>` : '<p class="empty">No downloads yet.</p>'}</section>`;
}
function renderProfile() {
  const u = S.user;
  $('main').innerHTML = `<section class="box"><div class="rh"><h2>${u ? 'Who’s watching?' : 'Your account'}</h2></div>${u ? `<div class="gridc" style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr))">${[[u.name, '#f2a64a'], ['Kids', '#7ad0ff'], ['Guest', '#9be07a']].map(([n, c]) => `<button class="box" style="text-align:center" data-toast="Switched to ${esc(n)}"><span class="ava" style="background:${c};width:64px;height:64px;margin:0 auto 8px;font-size:24px">${esc(n[0])}</span>${esc(n)}</button>`).join('')}</div><p class="empty">Signed in as ${esc(u.email)} on this computer. <button class="see" id="out">Sign out</button></p>` : `<p class="empty" style="margin-top:0">Accounts are stored on this computer for now. Syncing between devices arrives when the Lumen server goes live.</p><button class="btn w" id="openSign">Sign in or create account</button>`}</section>`;
}
function renderSettings() {
  $('main').innerHTML = `<section class="box"><div class="rh"><h2>Settings</h2></div><div class="dcols" style="margin-top:0">
  <div><h3>My accounts</h3><p class="empty" style="margin-top:0">Add the services you use. Sign in on each service’s own page inside Lumen; Lumen never sees your password.</p><ul class="lst">${SERVICES.map((v) => { const on = S.serv.includes(v.n); return `<li><span>${esc(v.n)}<br><small>${v.note ? esc(v.note) : v.free ? 'Free' : 'Subscription'}${on ? ' · added' : ''}</small></span><span style="display:flex;gap:6px"><button class="btn${on ? '' : ' w'}" data-serv="${esc(v.n)}">${on ? I.check + ' Added' : I.plus + ' Add'}</button><button class="btn" data-svc="${esc(v.home)}">Sign in</button></span></li>`; }).join('')}</ul>
  <h3 style="margin-top:22px">Country for availability</h3><label class="fld"><span class="sr">Country</span><select id="region">${REGIONS.map(([c, n]) => `<option value="${c}"${c === S.region ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
  <form class="keys" id="keyForm"><h3>Free API keys</h3><p class="empty" style="margin-top:0">Optional. Each adds a source; everything else works without them.</p>
  <label class="fld">TMDB key or read token<input id="kTmdb" value="${esc(S.keys.tmdb)}" autocomplete="off" spellcheck="false"></label>
  <p class="empty" style="margin-top:-6px">Posters, trailers and where to watch. Get one at <a href="https://www.themoviedb.org/settings/api" style="color:var(--amber)">themoviedb.org/settings/api</a>.</p>
  <label class="fld">YouTube Data API key<input id="kYt" value="${esc(S.keys.yt)}" autocomplete="off" spellcheck="false"></label>
  <p class="empty" style="margin-top:-6px">Official lecture and documentary channels. Create one in <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" style="color:var(--amber)">Google Cloud Console</a>.</p>
  <button class="btn w" type="submit">Save keys</button>
  <h3 style="margin-top:24px">Use on another device</h3><p class="empty" style="margin-top:0">Copy a code with your keys, accounts, watchlist and history, then paste it into Lumen on your iPad or another computer.</p>
  <label class="fld"><span class="sr">Settings code</span><input id="ioCode" placeholder="Paste a settings code here" autocomplete="off" spellcheck="false"></label>
  <div class="acts"><button class="btn" type="button" id="cpCode">Copy my settings code</button><button class="btn" type="button" id="inCode">Import code</button></div></form></div>
  ${L.checkUpdate ? `<div class="msg" style="margin-top:18px;border-style:solid"><span>App updates · you have Lumen <b id="appVer">…</b>. Lumen checks for new versions when it opens.</span><button class="btn" id="updCheck" data-upd="check">Check for updates</button></div>` : ''}
  <p class="empty">This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability data by JustWatch via TMDB.</p></section>`;
  if (L.appVersion) L.appVersion().then((v) => { if ($('appVer')) $('appVer').textContent = v; });
}

/* ---------- detail sheet ---------- */
let toastT;
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2800); }
function closeSheets() { document.querySelectorAll('.sheet.on').forEach((s) => s.classList.remove('on')); }

async function openDetail(key) {
  const x = ITEMS.get(key); if (!x) return;
  const inWl = !!S.wl[key];
  const head = `<button class="x" data-close aria-label="Close">${I.x}</button><div class="dart">${ph(x)}<img class="cv" src="${esc(x.back || x.cover)}" alt="" style="${x.back || x.wideCover ? '' : 'filter:blur(20px) brightness(.75);transform:scale(1.15)'}"><div class="shade"></div></div>`;
  const acts = `<div class="acts" id="dActs">${x.out ? `<button class="btn w" data-trailer="${esc(key)}">${I.playI} Watch trailer</button>` : `<button class="btn w" data-play="${esc(key)}">${I.playI} ${x.k === 'listen' ? 'Listen' : 'Play'}</button>`}<button class="btn" data-wl="${esc(key)}">${inWl ? I.check + ' In watchlist' : I.plus + ' Watchlist'}</button></div>`;
  $('dlg').innerHTML = head + `<div class="dbody"><div class="chips">${(x.g || []).map((g) => `<span class="chip">${esc(g)}</span>`).join('')}<span class="chip lic">${esc(x.lic)}</span></div><h2>${esc(x.t)}</h2><div class="meta" id="dMeta">${esc([x.y, x.len, x.src].filter(Boolean).join(' · '))}</div>${acts}
  <div class="dcols"><div><p style="margin:0 0 16px;color:#e6ddd5" id="dDesc">${esc(short(x.d || '', 900))}</p><div id="dList"><span class="skel" style="display:block;height:120px;aspect-ratio:auto;flex:none"></span></div></div><div class="facts" id="dFacts"></div></div></div>`;
  $('detail').classList.add('on'); $('dlg').querySelector('.x').focus();
  const facts = (rows) => { $('dFacts').innerHTML = '<h3>About this title</h3>' + rows.filter((r) => r[1]).map(([a, b]) => `<div><span>${esc(a)}</span>${esc(b)}</div>`).join(''); };
  try {
    if (x.ia) {
      const j = await iaMeta(x.ia); const md = j.metadata || {}, files = j.files || [];
      if (!$('detail').classList.contains('on')) return;
      const list = x.k === 'listen' ? pickAudio(files) : pickVideos(files);
      x.lic = licName(md.licenseurl); x.len = md.runtime || x.len;
      if (md.description) $('dDesc').textContent = short(plain(one(md.description)), 900);
      const main = list[0];
      $('dActs').insertAdjacentHTML('beforeend', `${main ? `<button class="btn" data-dlurl="${esc(fileUrl(x.ia, main.name))}">${I.dl} Download${main.size ? ' · ' + bytes(+main.size) : ''}</button>` : ''}<a class="btn" href="${esc(`${IA}/download/${encodeURIComponent(x.ia)}/${encodeURIComponent(x.ia)}_archive.torrent`)}" data-ext>${I.ext} Torrent</a>`);
      $('dList').innerHTML = list.length ? `<h3>${x.k === 'listen' ? 'Chapters' : list.length > 1 ? 'Episodes and parts' : 'Play'}</h3><ul class="lst">${list.slice(0, 80).map((f, i) => `<li><button data-play="${esc(key)}" data-ep="${i}"><span class="pb">${I.play}</span>${esc(short(epName(f, i), 70))}</button><small>${f.length ? fmt(+f.length) : ''}</small></li>`).join('')}</ul>` : '<div class="msg">This item has no streamable file. Try another title.</div>';
      facts([['Source', x.src], ['Licence', x.lic], ['Year', md.year || md.date], ['Length', md.runtime], ['Language', one(md.language)], ['Uploaded by', md.uploader ? 'Internet Archive member' : ''], ['Page', 'archive.org/details/' + x.ia]]);
      $('dFacts').insertAdjacentHTML('beforeend', `<div><span>More</span><a href="${esc(IA + '/details/' + encodeURIComponent(x.ia))}" data-ext style="color:var(--amber)">Open on archive.org</a></div>`);
    } else if (x.tmType) {
      const j = await getJSON(tmUrl('/' + (x.tmType || 'movie') + '/' + x.tm, '&append_to_response=videos,watch/providers'), tmOpt());
      if (!$('detail').classList.contains('on')) return;
      const tr = (j.videos?.results || []).find((v) => v.site === 'YouTube' && v.type === 'Trailer') || (j.videos?.results || []).find((v) => v.site === 'YouTube');
      x.trailer = tr ? tr.key : '';
      if (!tr) $('dActs').querySelector('[data-trailer]')?.remove();
      $('dMeta').textContent = [x.y, j.runtime ? Math.floor(j.runtime / 60) + 'h ' + (j.runtime % 60) + 'm' : j.number_of_seasons ? j.number_of_seasons + ' season' + (j.number_of_seasons > 1 ? 's' : '') : '', (j.genres || []).map((g) => g.name).join(', ')].filter(Boolean).join(' · ');
      const pr = (j['watch/providers']?.results || {})[S.region];
      const rname = (REGIONS.find((r) => r[0] === S.region) || [, S.region])[1];
      const groups = pr ? [['flatrate', 'With subscription'], ['free', 'Free'], ['ads', 'Free with ads'], ['rent', 'Rent'], ['buy', 'Buy']].flatMap(([g, lab]) => (pr[g] || []).map((p) => ({ ...p, lab }))) : [];
      groups.sort((a, b) => mySvc(b.provider_name) - mySvc(a.provider_name) || ['Free', 'Free with ads'].includes(b.lab) - ['Free', 'Free with ads'].includes(a.lab));
      const seen = new Set(); const uniq = groups.filter((p) => !seen.has(p.provider_name + p.lab) && seen.add(p.provider_name + p.lab));
      $('dList').innerHTML = `<h3>Where to watch in ${esc(rname)}</h3>${uniq.length ? `<ul class="lst">${uniq.slice(0, 12).map((p) => `<li><span style="display:flex;gap:10px;align-items:center">${p.logo_path ? `<img class="logo" src="https://image.tmdb.org/t/p/w92${esc(p.logo_path)}" alt="">` : ''}<span>${esc(p.provider_name)}<br><small>${esc(p.lab)}${mySvc(p.provider_name) ? ' · in your services' : ''}</small></span></span>${(() => { const v = svcOf(p.provider_name); const u = v && v.search ? v.search + encodeURIComponent(x.t) : pr.link; return `<button class="btn${mySvc(p.provider_name) || /Free/.test(p.lab) ? ' w' : ''}" data-svc="${esc(u)}">${I.playI} Watch</button>`; })()}</li>`).join('')}</ul>` : `<div class="msg">Not streaming in ${esc(rname)} right now. Try another country in Settings.</div>`}`;
      facts([['Source', 'TMDB'], ['Released', j.release_date || j.first_air_date], ['Rating', j.vote_average ? j.vote_average.toFixed(1) + ' / 10' : ''], ['Plays', 'In your streaming service']]);
    } else {
      $('dList').innerHTML = '';
      facts([['Source', x.src], ['Licence', x.lic], ['Year', x.y]]);
    }
  } catch (e) {
    $('dList').innerHTML = `<div class="msg">Couldn’t load details (${esc(e.message)}).</div>`;
  }
}

/* ---------- video player ---------- */
const V = $('vid'), P = $('player');
let cur = null, curEp = 0, curList = [], idleT, subTrack = null;
const srtToVtt = (s) => 'WEBVTT\n\n' + s.replace(/\r/g, '').replace(/(\d\d:\d\d:\d\d),(\d\d\d)/g, '$1.$2');
function wake() { P.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => { if (!V.paused) P.classList.add('idle'); }, 2600); }
function syncPP() { const pz = V.paused; P.classList.toggle('paused', pz); $('pp').innerHTML = pz ? I.playI : I.pause; $('pp').setAttribute('aria-label', pz ? 'Play' : 'Pause'); }
function showYT(id, title, sub) {
  closeSheets(); A.pause();
  V.pause(); V.removeAttribute('src'); V.load();
  $('ytbox').innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&modestbranding=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" title="${esc(title)}"></iframe>`;
  $('ptitle').firstChild.textContent = title; $('psub').textContent = sub;
  P.classList.add('on', 'yt'); $('upnext').classList.remove('on'); $('pback').focus();
}
async function openPlayer(key, ep) {
  const x = ITEMS.get(key); if (!x) return;
  const p = x.play || {};
  if (p.type === 'yt') { saveProg(x, 0.02, 0, ''); return showYT(p.id, x.t, x.src); }
  if (p.type === 'trailer') return playTrailer(key);
  if (p.type === 'radio' || p.type === 'ia-audio') return playAudio(x, ep);
  closeSheets(); A.pause();
  P.classList.remove('yt'); $('ytbox').innerHTML = '';
  cur = x; P.classList.add('on'); $('upnext').classList.remove('on');
  $('ptitle').firstChild.textContent = x.t; $('psub').textContent = 'Loading…';
  try {
    const j = await iaMeta(x.ia); const files = j.files || [];
    curList = pickVideos(files);
    if (!curList.length) { $('psub').textContent = 'No playable video in this item.'; return; }
    const saved = S.prog[key];
    curEp = ep != null ? +ep : saved ? saved.ep || 0 : 0;
    const f = curList[Math.min(curEp, curList.length - 1)];
    $('psub').textContent = (curList.length > 1 ? short(epName(f, curEp), 50) + ' · ' : '') + x.src + ' · ' + x.lic;
    if (subTrack) { subTrack.remove(); subTrack = null; }
    V.src = fileUrl(x.ia, f.name);
    const sf = pickSubs(files);
    if (sf) {
      fetch(fileUrl(x.ia, sf.name)).then((r) => r.text()).then((t) => {
        subTrack = document.createElement('track'); subTrack.kind = 'subtitles'; subTrack.srclang = 'en'; subTrack.label = 'English'; subTrack.default = true;
        subTrack.src = URL.createObjectURL(new Blob([/^WEBVTT/.test(t) ? t : srtToVtt(t)], { type: 'text/vtt' })); V.appendChild(subTrack);
        $('cc').disabled = false;
      }).catch(() => {});
    } else { $('cc').disabled = true; }
    V.addEventListener('loadedmetadata', () => { const s = S.prog[key]; if (s && s.ep === curEp && s.t > 5 && s.p < 0.97) V.currentTime = s.t; }, { once: true });
    V.play().catch(() => {}); wake(); $('pp').focus();
  } catch (e) { $('psub').textContent = 'Couldn’t load this title (' + e.message + ').'; }
}
async function playTrailer(key) {
  const x = ITEMS.get(key); if (!x) return;
  if (x.trailer === undefined) { try { const j = await getJSON(tmUrl('/' + (x.tmType || 'movie') + '/' + x.tm + '/videos'), tmOpt()); const t = j.results.find((v) => v.site === 'YouTube' && v.type === 'Trailer') || j.results.find((v) => v.site === 'YouTube'); x.trailer = t ? t.key : ''; } catch { x.trailer = ''; } }
  if (!x.trailer) return toast('No trailer found for this film.');
  showYT(x.trailer, x.t + ' · Trailer', 'Trailer on YouTube · the full film plays in your streaming service');
}
function saveProg(x, p, t, name) {
  S.prog[x.key] = { p, t, ep: curEp, epName: name, at: Date.now(), item: snap(x) };
  const ks = Object.keys(S.prog); if (ks.length > 200) ks.sort((a, b) => S.prog[a].at - S.prog[b].at).slice(0, ks.length - 200).forEach((k) => delete S.prog[k]);
  store.set('prog', S.prog);
}
function closePlayer() {
  V.pause(); $('ytbox').innerHTML = ''; P.classList.remove('on', 'yt');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  renderSide();
}
let lastSave = 0;
V.addEventListener('play', syncPP); V.addEventListener('pause', syncPP);
V.addEventListener('timeupdate', () => {
  const d = V.duration || 1, f = V.currentTime / d;
  $('pg').style.width = f * 100 + '%'; $('kn').style.left = f * 100 + '%';
  $('tm').textContent = fmt(V.currentTime) + ' / ' + fmt(V.duration); $('seek').setAttribute('aria-valuenow', Math.round(f * 100));
  if (V.buffered.length) $('bf').style.width = V.buffered.end(V.buffered.length - 1) / d * 100 + '%';
  if (cur && Date.now() - lastSave > 4000) { lastSave = Date.now(); saveProg(cur, f, V.currentTime, curList.length > 1 ? epName(curList[curEp], curEp) : ''); }
});
V.addEventListener('ended', () => {
  if (!cur) return;
  saveProg(cur, 1, 0, '');
  if (curEp + 1 < curList.length) { $('unT').textContent = epName(curList[curEp + 1], curEp + 1); $('upnext').classList.add('on'); $('unGo').dataset.ep = curEp + 1; }
});
V.addEventListener('error', () => { if (P.classList.contains('on') && V.getAttribute('src')) $('psub').textContent = 'This file couldn’t be played. Try another part or title.'; });
function seekTo(e) { const r = $('seek').getBoundingClientRect(); const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); if (V.duration) V.currentTime = f * V.duration; }
let drag = false;
$('seek').addEventListener('pointerdown', (e) => { drag = true; $('seek').setPointerCapture(e.pointerId); seekTo(e); });
$('seek').addEventListener('pointermove', (e) => { if (drag) seekTo(e); });
$('seek').addEventListener('pointerup', () => { drag = false; });
$('seek').addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') V.currentTime += 5; if (e.key === 'ArrowLeft') V.currentTime -= 5; });
const toggle = () => V.paused ? V.play().catch(() => {}) : V.pause();
$('pp').onclick = toggle; $('bigplay').onclick = toggle; V.addEventListener('click', toggle);
$('rw').onclick = () => { V.currentTime -= 10; }; $('ff').onclick = () => { V.currentTime += 10; };
$('vol').oninput = (e) => { V.volume = +e.target.value; V.muted = false; };
$('mute').onclick = () => { V.muted = !V.muted; $('mute').classList.toggle('on', V.muted); };
$('cc').onclick = () => { const t = V.textTracks[0]; if (!t) return toast('No subtitles for this title.'); const on = t.mode !== 'showing'; t.mode = on ? 'showing' : 'hidden'; $('cc').classList.toggle('on', on); $('cc').setAttribute('aria-pressed', on); };
const SP = [0.75, 1, 1.25, 1.5, 2];
$('spdMenu').innerHTML = SP.map((s) => `<button role="menuitemradio" data-spd="${s}" aria-checked="${s === 1}">${s}×</button>`).join('');
$('spd').onclick = (e) => { e.stopPropagation(); $('spdMenu').classList.toggle('on'); };
$('spdMenu').onclick = (e) => { const b = e.target.closest('[data-spd]'); if (!b) return; V.playbackRate = +b.dataset.spd; $('spd').textContent = b.dataset.spd + '×'; $('spdMenu').querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', x === b)); $('spdMenu').classList.remove('on'); };
$('fs').onclick = () => {
  if (document.fullscreenElement) return document.exitFullscreen().catch(() => {});
  if (P.requestFullscreen) return P.requestFullscreen().catch(() => V.webkitEnterFullscreen && V.webkitEnterFullscreen());
  if (V.webkitEnterFullscreen) V.webkitEnterFullscreen(); // iPad and iPhone Safari
};
$('nxt').onclick = () => { if (cur && curEp + 1 < curList.length) openPlayer(cur.key, curEp + 1); else toast('This is the last part.'); };
$('unGo').onclick = (e) => openPlayer(cur.key, +e.target.dataset.ep);
$('unNo').onclick = () => $('upnext').classList.remove('on');
$('pback').onclick = closePlayer; P.addEventListener('pointermove', wake);

/* ---------- audio player ---------- */
const A = $('aud');
let acur = null, aList = [], aEp = 0;
async function playAudio(x, ep) {
  closeSheets(); V.pause();
  acur = x; $('ath').innerHTML = cv(x); $('at').textContent = x.t; $('abar').classList.add('on');
  $('abar').classList.toggle('live', !!x.live);
  if (x.play.type === 'radio') { aList = []; $('as').textContent = x.src + ' · live'; A.src = x.play.url; A.play().catch(() => toast('This station isn’t answering. Try another.')); return; }
  $('as').textContent = 'Loading…';
  try {
    const j = await iaMeta(x.ia); aList = pickAudio(j.files || []);
    if (!aList.length) { $('as').textContent = 'No audio files in this item.'; return; }
    const saved = S.prog[x.key];
    aEp = ep != null ? +ep : saved ? saved.ep || 0 : 0;
    const f = aList[Math.min(aEp, aList.length - 1)];
    $('as').textContent = short(epName(f, aEp), 40) + ' · ' + (aEp + 1) + ' of ' + aList.length;
    A.src = fileUrl(x.ia, f.name);
    A.addEventListener('loadedmetadata', () => { const s = S.prog[x.key]; if (s && s.ep === aEp && s.t > 5) A.currentTime = s.t; }, { once: true });
    A.play().catch(() => {});
  } catch (e) { $('as').textContent = 'Couldn’t load (' + e.message + ').'; }
}
const syncA = () => { $('app').innerHTML = A.paused ? I.playI : I.pause; $('app').setAttribute('aria-label', A.paused ? 'Play' : 'Pause'); };
syncA(); A.addEventListener('play', syncA); A.addEventListener('pause', syncA);
let aSave = 0;
A.addEventListener('timeupdate', () => {
  $('aseek').value = A.duration && isFinite(A.duration) ? A.currentTime / A.duration * 100 : 0;
  if (acur && !acur.live && Date.now() - aSave > 4000) {
    aSave = Date.now(); curEp = aEp;
    const overall = (aEp + (A.duration ? A.currentTime / A.duration : 0)) / Math.max(1, aList.length);
    saveProg(acur, overall, A.currentTime, aList[aEp] ? 'Chapter ' + (aEp + 1) : '');
  }
});
A.addEventListener('ended', () => { if (acur && aList.length && aEp + 1 < aList.length) playAudio(acur, aEp + 1); });
$('aseek').oninput = (e) => { if (A.duration && isFinite(A.duration)) A.currentTime = e.target.value / 100 * A.duration; };
$('app').onclick = () => A.paused ? A.play().catch(() => {}) : A.pause();
$('ax').onclick = () => { A.pause(); A.removeAttribute('src'); $('abar').classList.remove('on'); renderSide(); };

/* ---------- downloads ---------- */
L.onDownload((d) => {
  S.dl[d.id] = { name: d.name, state: d.state, received: d.received, total: d.total, path: d.path };
  store.set('dl', S.dl);
  if (d.state === 'completed') toast(d.name + ' downloaded to Downloads › Lumen');
  if (d.state === 'interrupted' || d.state === 'cancelled') toast(d.name + ' stopped: ' + d.state);
  if (location.hash === '#downloads') renderDownloads();
});

/* ---------- account (stored on this computer for now) ---------- */
let mode = 'in';
function setMode(m) { mode = m; $('nameF').hidden = m === 'in'; $('sTitle').textContent = m === 'in' ? 'Sign in to Lumen' : 'Create your account'; $('sgo').textContent = m === 'in' ? 'Sign in' : 'Create account'; $('swap').textContent = m === 'in' ? 'Create a free account' : 'I already have an account'; $('serr').textContent = ''; }
function openSign() { setMode('in'); $('signin').classList.add('on'); $('semail').focus(); }
$('swap').onclick = () => setMode(mode === 'in' ? 'up' : 'in');
$('sform').addEventListener('submit', (e) => {
  e.preventDefault();
  const em = $('semail').value.trim(), pw = $('spass').value;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { $('serr').textContent = 'Enter a valid email address.'; return; }
  if (pw.length < 8) { $('serr').textContent = 'Password needs at least 8 characters.'; return; }
  const nm = mode === 'up' && $('sname').value.trim() ? $('sname').value.trim() : em.split('@')[0];
  S.user = { name: nm.charAt(0).toUpperCase() + nm.slice(1), email: em }; store.set('user', S.user);
  $('spass').value = ''; closeSheets(); renderUser(); if (location.hash === '#profile') renderProfile();
  toast('Signed in on this computer.');
});


/* ---------- in-app updates (desktop app only) ---------- */
let updLater = false;
function updBox(title, sub, actions, busy, pct) {
  $('updT').textContent = title; $('updS').textContent = sub || '';
  $('updA').innerHTML = actions || '';
  $('upd').classList.toggle('busy', !!busy);
  $('updBar').style.width = (pct || 0) + '%';
  $('upd').classList.add('on');
}
function onUpdate(u) {
  if (u.state === 'available') { if (updLater) return; updBox('Lumen ' + u.version + ' is available', 'You have ' + u.current + '. The update installs itself and Lumen restarts.', '<button class="btn w" data-upd="go">Update now</button><button class="btn" data-upd="later">Later</button>'); }
  else if (u.state === 'downloading') { const pct = u.total ? Math.round(u.received / u.total * 100) : 0; updBox('Downloading update…', u.total ? pct + '% of ' + bytes(u.total) : bytes(u.received), '', true, pct); }
  else if (u.state === 'installing') updBox('Installing Lumen ' + u.version + '…', 'Almost done.', '', true, 100);
  else if (u.state === 'restarting') updBox('Restarting Lumen…', 'It reopens by itself in a few seconds.', '', true, 100);
  else if (u.state === 'error') updBox('Update didn’t finish', u.error, '<button class="btn w" data-upd="go">Try again</button>' + (u.page ? `<a class="btn" href="${esc(u.page)}" data-ext>Download page</a>` : '') + '<button class="btn" data-upd="later">Close</button>');
}
if (L.onUpdate) L.onUpdate(onUpdate);
async function manualCheck() {
  if (!L.checkUpdate) return;
  const b = $('updCheck'); if (b) { b.disabled = true; b.textContent = 'Checking…'; }
  try {
    const u = await L.checkUpdate(); updLater = false;
    if (u.available) onUpdate({ state: 'available', version: u.latest, current: u.current });
    else toast('Lumen ' + u.current + ' is the newest version.');
  } catch (e) { toast('Couldn’t check for updates (' + e.message + ').'); }
  if (b) { b.disabled = false; b.textContent = 'Check for updates'; }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-upd]'); if (!b) return;
  if (b.dataset.upd === 'go') { L.installUpdate(); onUpdate({ state: 'downloading', received: 0, total: 0 }); }
  else if (b.dataset.upd === 'later') { updLater = true; $('upd').classList.remove('on'); }
  else if (b.dataset.upd === 'check') manualCheck();
});


/* ---------- streaming services inside Lumen (desktop app) ---------- */
const svcRect = () => { const r = $('svHost').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; };
function openSvc(url, label) {
  if (!L.svcOpen) { L.openService(url); return; }
  closeSheets(); V.pause(); A.pause();
  $('svc').classList.add('on', 'loading');
  try { $('svUrl').textContent = new URL(url).hostname.replace(/^www\./, ''); } catch {}
  $('svTitle').textContent = label || 'Loading…';
  requestAnimationFrame(() => L.svcOpen(url, svcRect()));
}
if (L.onSvc) {
  L.onSvc((d) => {
    if (d.closed) { $('svc').classList.remove('on', 'loading', 'full'); return; }
    $('svc').classList.toggle('loading', !!d.loading);
    if ('full' in d) $('svc').classList.toggle('full', !!d.full);
    if ('theater' in d) $('svc').classList.toggle('full', !!d.theater);
    if (d.title) $('svTitle').textContent = d.title;
    try { $('svUrl').textContent = new URL(d.url).hostname.replace(/^www\./, ''); } catch {}
    $('svBack').disabled = !d.canBack; $('svFwd').disabled = !d.canFwd;
  });
  const svcRO = new ResizeObserver(() => { if ($('svc').classList.contains('on')) L.svcBounds(svcRect()); });
  svcRO.observe($('svHost'));
  $('svBack').onclick = () => L.svcNav('back'); $('svFwd').onclick = () => L.svcNav('forward');
  $('svReload').onclick = () => L.svcNav('reload'); $('svExt').onclick = () => L.svcNav('external');
  $('svClose').onclick = () => L.svcNav('close');
}

/* ---------- events ---------- */
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.classList.add('bad'); }, true);
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-ext]');
  if (a) { e.preventDefault(); L.openExternal(a.href); return; }
  const t = e.target.closest('#clrHist,#cpCode,#inCode,[data-svc],[data-open],[data-play],[data-resume],[data-trailer],[data-wl],[data-dlurl],[data-show],[data-hero],[data-cat],[data-close],[data-toast],[data-serv],[data-retry],#clr,#openSign,#out,#userBtn,#bell');
  if (!t) { $('spdMenu').classList.remove('on'); if (e.target.classList.contains('sheet')) closeSheets(); return; }
  const d = t.dataset;
  if (d.svc) { const x = $('detail').classList.contains('on') ? ITEMS.get(($('dActs').querySelector('[data-wl]') || {}).dataset?.wl) : null; if (x) addHistory(x); openSvc(d.svc, x ? x.t : ''); return; }
  if (d.toast !== undefined) { toast(d.toast); return; }
  if (d.close !== undefined) { closeSheets(); return; }
  if (d.open) { const x = ITEMS.get(d.open); if (x && x.svc && !e.target.closest('.dlg') && !t.classList.contains('round') && L.svcOpen && watchDirect(x)) return; openDetail(d.open); return; }
  if (d.play) { openPlayer(d.play, d.ep); return; }
  if (d.resume) { const x = ITEMS.get(d.resume); if (x && x.svc && L.svcOpen && watchDirect(x)) return; openPlayer(d.resume); return; }
  if (d.trailer) { playTrailer(d.trailer); return; }
  if (d.wl) {
    const x = ITEMS.get(d.wl); if (!x) return;
    if (S.wl[x.key]) { delete S.wl[x.key]; toast('Removed from your watchlist'); } else { S.wl[x.key] = snap(x); toast('Added to your watchlist'); }
    store.set('wl', S.wl);
    if ($('detail').classList.contains('on')) { const b = $('dActs').querySelector('[data-wl]'); if (b) b.innerHTML = S.wl[x.key] ? I.check + ' In watchlist' : I.plus + ' Watchlist'; }
    renderWlSide();
    if (location.hash === '#watchlist') renderView(); else drawHero();
    return;
  }
  if (d.dlurl) { L.download(d.dlurl).then((ok) => toast(ok === false ? 'This file can’t be downloaded.' : 'Downloading to Downloads › Lumen')); return; }
  if (d.show) { const x = S.dl[d.show]; if (x) L.showFile(x.path); return; }
  if (d.hero) { S.hero += +d.hero; drawHero(); return; }
  if (d.cat) { S.cat = d.cat; S.hero = 0; S.q = ''; $('q').value = ''; renderPills(); if (location.hash && location.hash !== '#home') location.hash = 'home'; else renderView(); window.scrollTo(0, 0); $('main').scrollTo(0, 0); return; }
  if (d.serv) { const i = S.serv.indexOf(d.serv); i < 0 ? S.serv.push(d.serv) : S.serv.splice(i, 1); store.set('serv2', S.serv); renderSettings(); return; }
  if (d.retry !== undefined) { renderView(); return; }
  if (t.id === 'clrHist') { S.prog = {}; store.set('prog', S.prog); renderSide(); renderView(); toast('Watch history cleared'); return; }
  if (t.id === 'cpCode') { const code = btoa(unescape(encodeURIComponent(JSON.stringify({ v: 1, keys: S.keys, serv: S.serv, region: S.region, wl: S.wl, prog: S.prog, user: S.user })))); (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(() => toast('Settings code copied. Paste it in Lumen on your other device.')).catch(() => { $('ioCode').value = code; $('ioCode').select(); toast('Copy the code from the box.'); }); return; }
  if (t.id === 'inCode') { try { const d = JSON.parse(decodeURIComponent(escape(atob($('ioCode').value.trim())))); ['keys', 'serv', 'region', 'wl', 'prog', 'user'].forEach((k) => { if (d[k] !== undefined) { S[k] = d[k]; store.set(k === 'serv' ? 'serv2' : k, d[k]); } }); GENRES = null; renderUser(); renderSide(); renderSettings(); toast('Settings, watchlist and history imported.'); } catch { toast('That code didn’t work. Copy it again.'); } return; }
  if (t.id === 'clr') { S.q = ''; $('q').value = ''; renderView(); return; }
  if (t.id === 'openSign' || (t.id === 'userBtn' && !S.user)) { openSign(); return; }
  if (t.id === 'userBtn') { location.hash = 'profile'; return; }
  if (t.id === 'out') { S.user = null; store.set('user', null); renderUser(); renderProfile(); toast('Signed out'); return; }
  if (t.id === 'bell') { toast('New classic TV episodes are listed under Recently added.'); }
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'keyForm') return;
  e.preventDefault();
  S.keys = { tmdb: $('kTmdb').value.trim(), yt: $('kYt').value.trim() }; GENRES = null;
  store.set('keys', S.keys); toast('Keys saved. Blockbusters and lectures now load.');
});
document.addEventListener('change', (e) => { if (e.target.id === 'region') { S.region = e.target.value; store.set('region', S.region); toast('Availability now checked for ' + e.target.selectedOptions[0].textContent); } });
let qT;
$('q').addEventListener('input', (e) => { clearTimeout(qT); qT = setTimeout(() => { S.q = e.target.value.trim(); if (location.hash && location.hash !== '#home') location.hash = 'home'; else renderView(); }, 400); });
document.addEventListener('keydown', (e) => {
  if (P.classList.contains('on')) {
    wake();
    if (e.key === 'Escape') { if (!document.fullscreenElement) closePlayer(); return; }
    if (e.target.tagName === 'INPUT' || P.classList.contains('yt')) return;
    if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); }
    else if (e.key === 'ArrowRight') V.currentTime += 10; else if (e.key === 'ArrowLeft') V.currentTime -= 10;
    else if (e.key === 'm') $('mute').click(); else if (e.key === 'c') $('cc').click(); else if (e.key === 'f') $('fs').click();
    return;
  }
  if (e.key === 'Escape') closeSheets();
  if (e.key === '/' && e.target.tagName !== 'INPUT') { e.preventDefault(); $('q').focus(); }
});
window.addEventListener('hashchange', renderView);

// Desktop app: settings, keys and progress are kept in a file by the app, so they survive restarts and updates
async function boot() {
  if (L.loadData) {
    try {
      const d = await L.loadData() || {};
      for (const [k, v] of Object.entries(d)) { try { localStorage.setItem('lumen.' + k, JSON.stringify(v)); } catch {} }
      // first run with the file: copy what this window already had into it
      for (const k of ['user', 'wl', 'prog', 'serv2', 'region', 'keys', 'dl', 'ytch']) if (!(k in d)) { const v = store.get(k, undefined); if (v !== undefined) L.saveData(k, v); }
      Object.assign(S, { user: store.get('user', null), wl: store.get('wl', {}), prog: store.get('prog', {}), serv: store.get('serv2', S.serv), region: store.get('region', 'BA'), keys: store.get('keys', { tmdb: '', yt: '' }), dl: store.get('dl', {}) });
    } catch {}
  }
  renderPills(); renderUser(); renderSide(); renderView();
}
boot();
}
