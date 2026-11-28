/* US Car Library - static, no build step. Data: data/index.json (+ lazy data/makes/<slug>.json). */
(() => {
'use strict';
const $main = document.getElementById('main');
const CONF_HELP = {
  high: 'High: confirmed by EPA data or by two or more independent sources.',
  medium: 'Medium: a single US-focused source (timeline, model article, or Classic Car Database).',
  low: 'Low: a single global or import-only source; US-sale years may not be exact.'
};
const SRC_NAMES = {EPA:'EPA / fueleconomy.gov', VPIC:'NHTSA vPIC', WIKI_TIMELINE:'Wikipedia timeline', WIKI_TIMELINE_GLOBAL:'Wikipedia global timeline',
  WIKI_ARTICLE:'Wikipedia article', WIKI_ARTICLE_IMPORT:'Wikipedia article (import)', CCDB:'Classic Car Database', WIKI_CURATED:'Wikipedia (quote-checked)',
  WIKI_GEN_INFOBOX:'Wikipedia generation infobox', WIKI_US_YEARS:'Wikipedia US sale years'};

const SRC_SHORT = {WIKI_TIMELINE:'Wiki timeline', WIKI_TIMELINE_GLOBAL:'Wiki global timeline', WIKI_ARTICLE:'Wiki article', WIKI_ARTICLE_IMPORT:'Wiki article', CCDB:'CCDB', WIKI_CURATED:'Wikipedia', WIKI_GEN_INFOBOX:'Wiki infobox', WIKI_US_YEARS:'Wiki US years'};
/* ---------- helpers ---------- */
const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const wikiUrl = t => 'https://en.wikipedia.org/wiki/' + encodeURIComponent(String(t).trim().replace(/ /g,'_')).replace(/%2F/g,'/').replace(/%3A/g,':').replace(/%28/g,'(').replace(/%29/g,')');
const wikiLink = (t, label) => `<a href="${esc(wikiUrl(t))}" target="_blank" rel="noopener">${esc(label ?? t)}</a>`;
function linkify(text) {
  if (!text) return '';
  let s = esc(text);
  s = s.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, t, l) => wikiLink(t.replace(/&amp;/g,'&'), (l || t).replace(/&amp;/g,'&')));
  s = s.replace(/(Template:[^;\[\]<]*?)(?= -&gt;|;|$)/g, (m) => wikiLink(m.replace(/&amp;/g,'&')));
  s = s.replace(/(Category:[^;\[\]<]*?)(?=;|$)/g, (m) => wikiLink(m.replace(/&amp;/g,'&')));
  s = s.replace(/Wikipedia '([^']+)'/g, (_, t) => `Wikipedia '${wikiLink(t.replace(/&amp;/g,'&'))}'`);
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, (_, p, u) => `${p}<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
  return s;
}
const wikiList = v => (v || '').split(' | ').filter((x,i,a)=>x && a.indexOf(x)===i).map(t => wikiLink(t)).join(', ');
const cf = c => c ? `<span class="cf ${esc(c)}" title="${esc(CONF_HELP[c]||'')}">${esc(c)}</span>` : '';
const yr = (a,b) => a === b ? `${a}` : `${a}–${b}`;
const slugOf = {}; let IDX = null; const shards = {};
const dec = y => Math.floor(y/10)*10;
const hasQ = o => Object.values(o).some(v => v);

async function loadIndex() {
  if (IDX) return IDX;
  const r = await fetch('data/index.json'); IDX = await r.json();
  IDX.makeObjs = IDX.makes.map(([slug,name,parent,country,nm,ny,f,l]) => ({slug,name,parent,country,nm,ny,f,l}));
  IDX.makeObjs.forEach(m => slugOf[m.slug] = m);
  IDX.rows = IDX.models.map(([mi, id, name, line, f, l, flat]) => {
    const mk = IDX.makeObjs[mi];
    return {mi, id, name, line, f, l, flat, mk, hay: `${mk.name} ${name} ${line}`.toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ')};
  });
  IDX.minY = Math.min(...IDX.rows.map(r => r.f)); IDX.maxY = Math.max(...IDX.rows.map(r => r.l));
  return IDX;
}
async function loadShard(slug) {
  if (!shards[slug]) shards[slug] = fetch(`data/makes/${slug}.json`).then(r => { if (!r.ok) throw new Error('not found'); return r.json(); });
  return shards[slug];
}
function parseHash() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = h.split('?');
  return {parts: path.split('/').filter(Boolean).map(decodeURIComponent), q: new URLSearchParams(qs || '')};
}
const setTitle = t => document.title = t ? `${t} · US Car Library` : 'US Car Library, 1950 to now';

/* ---------- home / search ---------- */
const PAGE = 100;
const homeState = {shown: PAGE};
function readFilters(q) {
  return {q: q.get('q') || '', make: q.get('make') || '', from: q.get('from') || '', to: q.get('to') || '', cls: q.get('cls') || '', conf: q.get('conf') || ''};
}
function filtersHash(f) {
  const p = new URLSearchParams(); for (const [k,v] of Object.entries(f)) if (v) p.set(k, v);
  const s = p.toString(); return '#/' + (s ? '?' + s : '');
}
function runSearch(f) {
  const toks = f.q.toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(Boolean);
  const from = f.from ? +f.from : -Infinity, to = f.to ? +f.to : Infinity;
  const ci = f.cls ? IDX.classes.indexOf(f.cls) : null, fi = f.conf ? IDX.conf.indexOf(f.conf) : null;
  const yearFilter = f.from || f.to || f.cls || f.conf;
  const out = []; let years = 0;
  for (const r of IDX.rows) {
    if (f.make && r.mk.slug !== f.make) continue;
    if (toks.length && !toks.every(t => r.hay.includes(t))) continue;
    let n = 0, mn = 1e9, mx = 0;
    if (yearFilter) {
      for (let i = 0; i < r.flat.length; i += 3) {
        const y = r.flat[i];
        if (y < from || y > to) continue;
        if (ci !== null && r.flat[i+1] !== ci) continue;
        if (fi !== null && r.flat[i+2] !== fi) continue;
        n++; if (y < mn) mn = y; if (y > mx) mx = y;
      }
      if (!n) continue;
    } else { n = r.flat.length / 3; mn = r.f; mx = r.l; }
    years += n;
    const name = r.name.toLowerCase();
    const score = toks.length ? (name === f.q.toLowerCase().trim() ? 0 : name.startsWith(toks[0]) ? 1 : r.mk.name.toLowerCase().startsWith(toks[0]) ? 2 : 3) : 3;
    out.push({r, n, mn, mx, score});
  }
  out.sort((a,b) => a.score - b.score || a.r.mk.name.localeCompare(b.r.mk.name) || a.r.name.localeCompare(b.r.name, undefined, {numeric:true}));
  return {out, years};
}
function opts(list, cur, any) {
  return `<option value="">${any}</option>` + list.map(([v,l]) => `<option value="${esc(v)}"${String(v)===String(cur)?' selected':''}>${esc(l)}</option>`).join('');
}
function renderHome(q) {
  const f = readFilters(q);
  setTitle('');
  const years = []; for (let y = IDX.minY; y <= IDX.maxY; y++) years.push([y, y]);
  const decades = []; for (let d = dec(IDX.minY); d <= dec(IDX.maxY); d += 10) decades.push([d, `${d}s`]);
  const curDec = (f.from && f.to && +f.from % 10 === 0 && +f.to === +f.from + 9) ? f.from : '';
  const T = IDX.totals;
  $main.innerHTML = `
  <section class="hero"><h1>Every US-market vehicle, ${IDX.minY} to ${IDX.maxY}</h1>
  <p>${T.makes} makes · ${T.models.toLocaleString()} models · ${T.years.toLocaleString()} model years · ${T.trims.toLocaleString()} trims and engines. Search, filter, then drill down: make → model → year timeline → trims, engines, specs and sources.</p></section>
  <form class="card panel" id="f" autocomplete="off" role="search">
    <div class="search"><input id="q" type="search" placeholder="Search make or model, e.g. “mustang”, “ford f-150”, “datsun”" value="${esc(f.q)}" aria-label="Search make or model" autofocus>
    <button type="button" id="reset" title="Clear search and filters">Reset</button></div>
    <div class="filters">
      <label>Make<select id="make">${opts(IDX.makeObjs.map(m => [m.slug, m.name]), f.make, 'All makes')}</select></label>
      <label>Decade<select id="dec">${opts(decades, curDec, 'Any decade')}</select></label>
      <label>From year<select id="from">${opts(years, f.from, 'Any')}</select></label>
      <label>To year<select id="to">${opts(years, f.to, 'Any')}</select></label>
      <label>Vehicle class<select id="cls">${opts(IDX.classes.map(c => [c, c]), f.cls, 'Any class')}</select></label>
      <label>Confidence<select id="conf">${opts(IDX.conf.map(c => [c, c]), f.conf, 'Any')}</select></label>
    </div>
  </form>
  <div id="results" aria-live="polite"></div>`;
  const form = document.getElementById('f'); const E = form.elements;
  const cur = () => ({q: E.q.value.trim(), make: E.make.value, from: E.from.value, to: E.to.value, cls: E.cls.value, conf: E.conf.value});
  const go = (replace) => { const h = filtersHash(cur()); homeState.shown = PAGE; if (replace) history.replaceState(null, '', h), renderResults(cur()); else location.hash = h; };
  let t; E.q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => go(true), 120); });
  form.addEventListener('submit', e => e.preventDefault());
  for (const id of ['make','from','to','cls','conf']) E[id].addEventListener('change', () => { syncDec(); go(true); });
  E.dec.addEventListener('change', () => { const d = E.dec.value; E.from.value = d; E.to.value = d ? +d + 9 : ''; go(true); });
  const syncDec = () => { const a = +E.from.value, b = +E.to.value; E.dec.value = (a && b && a % 10 === 0 && b === a + 9) ? a : ''; };
  document.getElementById('reset').onclick = () => { history.replaceState(null,'','#/'); renderHome(new URLSearchParams()); };
  renderResults(f);
}
function renderResults(f) {
  const el = document.getElementById('results');
  if (!el) return;
  const active = hasQ(f);
  if (!active) { el.innerHTML = makesBrowse(); return; }
  const {out, years} = runSearch(f);
  const toks = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  const matchMakes = (!f.make && toks.length) ? IDX.makeObjs.filter(m => toks.every(t => m.name.toLowerCase().includes(t))).slice(0, 8) : [];
  const shown = out.slice(0, homeState.shown);
  const rows = shown.map(({r, n, mn, mx}) => {
    const filt = (f.from || f.to || f.cls || f.conf);
    return `<tr><td><a href="#/make/${r.mk.slug}">${esc(r.mk.name)}</a></td>
      <td><a class="row-link" href="#/model/${r.mk.slug}/${r.id}">${esc(r.name)}</a>${r.line !== r.name ? `<div class="muted small">${esc(r.line)} line</div>` : ''}</td>
      <td class="num">${yr(mn, mx)}</td><td class="num">${n}${filt ? ` <span class="muted small">of ${r.flat.length/3}</span>` : ''}</td></tr>`;
  }).join('');
  el.innerHTML = `
  ${matchMakes.length ? `<h2>Makes</h2><div class="grid">${matchMakes.map(makeCard).join('')}</div>` : ''}
  <div class="summary"><h2 style="margin:0">Models</h2><span class="muted"><b>${out.length.toLocaleString()}</b> models · ${years.toLocaleString()} model years</span></div>
  ${out.length ? `<div class="card tscroll"><table><thead><tr><th>Make</th><th>Model</th><th>Years</th><th>Matching years</th></tr></thead><tbody>${rows}</tbody></table></div>
   ${out.length > shown.length ? `<button class="more" id="more">Show more (${(out.length - shown.length).toLocaleString()} remaining)</button>` : ''}`
   : '<div class="card empty">No models match. Try fewer filters or a different spelling.</div>'}`;
  const more = document.getElementById('more');
  if (more) more.onclick = () => { homeState.shown += PAGE; renderResults(f); };
}
const makeCard = m => `<a class="card make-card" href="#/make/${m.slug}" data-prefetch="${m.slug}"><b>${esc(m.name)}</b><span>${yr(m.f, m.l)} · ${m.nm} model${m.nm===1?'':'s'}${m.country ? ' · ' + esc(m.country) : ''}</span></a>`;
function makesBrowse() {
  const ms = IDX.makeObjs.slice().sort((a,b) => a.name.localeCompare(b.name));
  const groups = {}; ms.forEach(m => { const L = /[A-Z]/i.test(m.name[0]) ? m.name[0].toUpperCase() : '#'; (groups[L] ||= []).push(m); });
  const letters = Object.keys(groups).sort();
  return `<div class="summary"><h2 style="margin:0">All makes</h2><span class="muted">${ms.length} makes</span></div>
  <div class="letters">${letters.map(L => `<a href="#/" data-jump="L${L==='#'?'num':L}">${L}</a>`).join('')}</div>
  ${letters.map(L => `<div class="letter-h" id="L${L==='#'?'num':L}">${L}</div><div class="grid">${groups[L].map(makeCard).join('')}</div>`).join('')}`;
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-jump]'); if (!a) return;
  e.preventDefault(); document.getElementById(a.dataset.jump)?.scrollIntoView({behavior:'smooth', block:'start'});
});
document.addEventListener('mouseover', e => { const a = e.target.closest('[data-prefetch]'); if (a) loadShard(a.dataset.prefetch).catch(()=>{}); });

/* ---------- make page ---------- */
async function renderMake(slug, q) {
  const mk = slugOf[slug];
  if (!mk) return notFound();
  setTitle(mk.name);
  $main.innerHTML = `<div class="crumbs"><a href="#/">All makes</a> › ${esc(mk.name)}</div><h1>${esc(mk.name)}</h1><p class="muted">Loading models…</p>`;
  const shard = await loadShard(slug);
  const span = Math.max(1, mk.l - mk.f);
  const classes = [...new Set(shard.models.flatMap(m => m.ys.map(y => y.c).filter(Boolean)))].sort();
  const state = {q: q.get('q') || '', cls: q.get('cls') || '', sort: q.get('sort') || 'name'};
  $main.innerHTML = `
  <div class="crumbs"><a href="#/">All makes</a> › ${esc(mk.name)}</div>
  <h1>${esc(mk.name)}</h1>
  <div class="meta"><span><b>${yr(mk.f, mk.l)}</b></span><span><b>${mk.nm}</b> models</span><span><b>${mk.ny.toLocaleString()}</b> model years</span>
  ${shard.parent ? `<span>Parent: <b>${esc(shard.parent)}</b></span>` : ''}${shard.country ? `<span>Origin: <b>${esc(shard.country)}</b></span>` : ''}
  <span><a href="${esc(wikiUrl(mk.name))}" target="_blank" rel="noopener">Wikipedia ↗</a></span></div>
  <div class="inline-filter">
    <input id="mq" type="search" placeholder="Filter ${esc(mk.name)} models" aria-label="Filter models" value="${esc(state.q)}">
    <select id="mcls" aria-label="Vehicle class"><option value="">Any class</option>${classes.map(c => `<option${c===state.cls?' selected':''}>${esc(c)}</option>`).join('')}</select>
    <select id="msort" aria-label="Sort"><option value="name"${state.sort==='name'?' selected':''}>Sort: name</option><option value="first"${state.sort==='first'?' selected':''}>Sort: first year</option><option value="last"${state.sort==='last'?' selected':''}>Sort: last year</option><option value="years"${state.sort==='years'?' selected':''}>Sort: most years</option></select>
  </div><div class="card tscroll"><table><thead><tr><th>Model</th><th>Years</th><th>Timeline</th><th>Class</th><th>Yrs</th></tr></thead><tbody id="mrows"></tbody></table></div>`;
  const draw = () => {
    const toks = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    let ms = shard.models.filter(m => (!toks.length || toks.every(t => (m.n + ' ' + (m.ln||'')).toLowerCase().includes(t))) && (!state.cls || m.ys.some(y => y.c === state.cls)));
    const cmp = {name:(a,b)=>a.n.localeCompare(b.n,undefined,{numeric:true}), first:(a,b)=>a.ys[0].y-b.ys[0].y||a.n.localeCompare(b.n), last:(a,b)=>b.ys.at(-1).y-a.ys.at(-1).y||a.n.localeCompare(b.n), years:(a,b)=>b.ys.length-a.ys.length||a.n.localeCompare(b.n)}[state.sort];
    ms = ms.slice().sort(cmp);
    document.getElementById('mrows').innerHTML = ms.map(m => {
      const f = m.ys[0].y, l = m.ys.at(-1).y;
      const cl = [...new Set(m.ys.map(y => y.c).filter(Boolean))];
      return `<tr><td><a class="row-link" href="#/model/${slug}/${m.id}">${esc(m.n)}</a>${m.ln && m.ln !== m.n ? `<div class="muted small">${esc(m.ln)} line</div>` : ''}</td>
      <td class="num">${yr(f, l)}</td><td><div class="bar" title="${yr(f,l)}"><i style="left:${(f-mk.f)/span*100}%;width:${Math.max(1.5,(l-f+1)/(span+1)*100)}%"></i></div></td>
      <td>${cl.map(c => `<span class="tag">${esc(c)}</span>`).join('')}</td><td class="num">${m.ys.length}</td></tr>`;
    }).join('') || '<tr><td colspan="5" class="empty">No models match.</td></tr>';
    const p = new URLSearchParams(); if (state.q) p.set('q', state.q); if (state.cls) p.set('cls', state.cls); if (state.sort !== 'name') p.set('sort', state.sort);
    history.replaceState(null, '', `#/make/${slug}${p.toString() ? '?' + p : ''}`);
  };
  document.getElementById('mq').oninput = e => { state.q = e.target.value; draw(); };
  document.getElementById('mcls').onchange = e => { state.cls = e.target.value; draw(); };
  document.getElementById('msort').onchange = e => { state.sort = e.target.value; draw(); };
  draw();
}

/* ---------- model page + year drill-down ---------- */
async function renderModel(slug, id, yearStr) {
  const mk = slugOf[slug]; if (!mk) return notFound();
  $main.innerHTML = `<div class="crumbs"><a href="#/">All makes</a> › <a href="#/make/${slug}">${esc(mk.name)}</a></div><p class="muted">Loading…</p>`;
  const shard = await loadShard(slug);
  const m = shard.models.find(x => String(x.id) === String(id)); if (!m) return notFound();
  const years = m.ys.map(y => y.y);
  const y = yearStr && years.includes(+yearStr) ? +yearStr : null;
  setTitle(`${mk.name} ${m.n}${y ? ' ' + y : ''}`);
  const classes = [...new Set(m.ys.map(v => v.c).filter(Boolean))];
  const byDec = {}; m.ys.forEach(v => (byDec[dec(v.y)] ||= []).push(v));
  const chip = v => `<a class="chip ${esc(v.cf)}${v.y === y ? ' sel' : ''}" href="#/model/${slug}/${m.id}/${v.y}" title="${esc(v.cf)} confidence${v.c ? ' · ' + esc(v.c) : ''}"><b>${v.y}</b><small>${esc(v.c || '·')}</small></a>`;
  $main.innerHTML = `
  <div class="crumbs"><a href="#/">All makes</a> › <a href="#/make/${slug}">${esc(mk.name)}</a> › ${esc(m.n)}</div>
  <h1>${esc(mk.name)} ${esc(m.n)}</h1>
  <div class="meta"><span><b>${yr(years[0], years.at(-1))}</b></span><span><b>${m.ys.length}</b> model year${m.ys.length===1?'':'s'}</span>
  ${m.ln && m.ln !== m.n ? `<span>Model line: <b>${esc(m.ln)}</b></span>` : ''}${classes.length ? `<span>Class: <b>${esc(classes.join(', '))}</b></span>` : ''}
  ${m.ly ? `<span>Layout: <b>${esc(m.ly)}</b></span>` : ''}${m.a ? `<span>Assembly: <b>${esc(m.a)}</b></span>` : ''}
  ${m.w ? `<span>${m.w.split(' | ').slice(0,3).map(t => wikiLink(t, t + ' ↗')).join(' · ')}</span>` : ''}</div>
  <section class="card panel"><h3>Model-year timeline</h3>
    ${Object.keys(byDec).sort().map(d => `<div class="dec"><h4>${d}s</h4><div class="tl">${byDec[d].map(chip).join('')}</div></div>`).join('')}
    <div class="legend"><span><i style="background:var(--hi)"></i>high confidence</span><span><i style="background:var(--md)"></i>medium</span><span><i style="background:var(--lo)"></i>low</span><span>Select a year for trims, engines and sources</span></div>
  </section>
  <div id="year">${y ? '' : '<p class="muted" style="margin-top:16px">Pick a year above to see its trims, engines, drivetrain, specs and source citations.</p>'}</div>`;
  if (y) { renderYear(mk, m, m.ys.find(v => v.y === y)); document.getElementById('year').scrollIntoView({block:'nearest'}); }
}
const dl = rows => `<dl class="dl">${rows.filter(r => r[1]).map(([k,v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
function renderYear(mk, m, v) {
  const idx = m.ys.indexOf(v), prev = m.ys[idx-1], next = m.ys[idx+1];
  const nav = (x, lab) => x ? `<a class="btn" href="#/model/${slugOf[mk.slug].slug}/${m.id}/${x.y}">${lab}</a>` : `<span class="btn muted" style="opacity:.4">${lab}</span>`;
  const engines = [...new Set((v.t || []).map(t => t[3]).filter(Boolean))];
  const trimRows = (v.t || []);
  const hasCols = i => trimRows.some(t => t[i]);
  const cols = [[0,'Variant'],[1,'Series'],[2,'Body'],[3,'Engine'],[4,'HP'],[5,'Wheelbase'],[6,'Drive'],[7,'Transmission'],[8,'Fuel'],[9,'EPA class']].filter(([i]) => hasCols(i));
  const trimLink = t => t[11] ? `<a href="${esc(t[11])}" target="_blank" rel="noopener" title="Classic Car Database spec page">CCDB ↗</a>` : t[10] ? `<a href="https://www.fueleconomy.gov/feg/noframes/${t[10]}.shtml" target="_blank" rel="noopener" title="EPA fuel economy page">EPA ${t[10]} ↗</a>` : '';
  const LIM = 60;
  const trHtml = (list) => list.map(t => `<tr>${cols.map(([i]) => `<td${i===4||i===5?' class="num"':''}>${esc(t[i] ?? '')}</td>`).join('')}<td class="num">${trimLink(t)}</td></tr>`).join('');
  const sp = v.sp || {};
  const vpicUrl = `https://vpic.nhtsa.dot.gov/api/vehicles/GetModelsForMakeYear/make/${encodeURIComponent(mk.name)}/modelyear/${v.y}?format=json`;
  const refs = [];
  for (const c of v.s) {
    if (c === 'EPA') refs.push(`<li><span class="badge" title="${esc(SRC_NAMES.EPA)}">EPA</span>fueleconomy.gov vehicle records: <span class="ids">${(v.ep||[]).slice(0,40).map(i => `<a href="https://www.fueleconomy.gov/feg/noframes/${i}.shtml" target="_blank" rel="noopener">#${i}</a>`).join('')}${(v.ep||[]).length>40?` <span class="muted">+${v.ep.length-40} more</span>`:''}</span></li>`);
    else if (c === 'VPIC') refs.push(`<li><span class="badge" title="${esc(SRC_NAMES.VPIC)}">vPIC</span><a href="${esc(vpicUrl)}" target="_blank" rel="noopener">NHTSA vPIC models for ${esc(mk.name)} ${v.y} ↗</a> <span class="muted small">${(v.rf||[]).filter(r=>r[0]==='VPIC').map(r=>esc(r[1])).join('; ')}</span></li>`);
  }
  const cc = (v.rf || []).filter(r => r[0] === 'CCDB' && r[2]);
  if (cc.length) refs.push(`<li><span class="badge" title="${esc(SRC_NAMES.CCDB)}">CCDB</span>Classic Car Database spec pages: <span class="ids">${cc.slice(0,30).map(r => `<a href="${esc(r[2])}" target="_blank" rel="noopener" title="${esc(r[1])}">${esc(r[1].replace(/^\d{4} /,'')).slice(0,48)} ↗</a>`).join('<br>')}</span>${cc.length>30?` <span class="muted">+${cc.length-30} more (see trims table)</span>`:''}</li>`);
  for (const r of (v.rf || [])) {
    if (r[0] === 'VPIC' || (r[0] === 'CCDB' && r[2])) continue;
    refs.push(`<li><span class="badge" title="${esc(SRC_NAMES[r[0]]||r[0])}">${esc(SRC_SHORT[r[0]] || r[0])}</span>${linkify(r[1])}${r[2] ? ` <a href="${esc(r[2])}" target="_blank" rel="noopener">source ↗</a>` : ''}</li>`);
  }
  (v.spd || []).slice(0, 8).forEach(d => refs.push(`<li><span class="badge">Wiki generation</span>${linkify(d)}</li>`));
  if (v.w) refs.push(`<li><span class="badge">Article</span>${wikiList(v.w)}</li>`);
  document.getElementById('year').innerHTML = `
  <section class="card panel" style="margin-top:16px">
    <div class="yhead"><h2>${v.y} ${esc(mk.name)} ${esc(m.n)}</h2><div>${nav(prev, '← ' + (prev ? prev.y : ''))} ${nav(next, (next ? next.y : '') + ' →')}</div></div>
    ${v.us ? `<div class="note"><b>US market:</b> ${esc(v.us)}</div>` : ''}
    ${v.n ? `<div class="note">${esc(v.n)}</div>` : ''}
    ${dl([['Confidence', cf(v.cf)],['Vehicle class', esc(v.c)],['Size class', esc(v.z)],['Body styles', (v.b||'').split(',').filter(Boolean).map(x=>`<span class="tag">${esc(x.trim())}</span>`).join('')],
      ['Raw vehicle type', esc(v.vt)],['Engines (trims)', engines.map(e => `<span class="tag">${esc(e)}</span>`).join('')],
      ['Engines (Wikipedia)', (v.ew||'').split(/[;,]\s*(?![^()]*\))/).filter(Boolean).length ? esc(v.ew) : ''],
      ['Sources', v.s.map(c => `<span class="badge" title="${esc(SRC_NAMES[c]||c)}">${esc(c)}</span>`).join('')]])}
  </section>
  ${trimRows.length ? `<section class="card panel" style="margin-top:14px"><h3>Trims, engines and drivetrain <span class="muted small">(${trimRows.length})</span></h3>
    <div class="tscroll"><table><thead><tr>${cols.map(c => `<th>${c[1]}</th>`).join('')}<th>Source</th></tr></thead><tbody id="tb">${trHtml(trimRows.slice(0, LIM))}</tbody></table></div>
    ${trimRows.length > LIM ? `<button class="more" id="tmore">Show all ${trimRows.length} trims</button>` : ''}</section>` : `<section class="card panel" style="margin-top:14px"><h3>Trims, engines and drivetrain</h3><p class="muted">No trim-level source for this model year (trim data comes from EPA for 1984+ and Classic Car Database for 1950–75 US makes).</p></section>`}
  ${(sp.engine || sp.body_style || sp.class) ? `<section class="card panel" style="margin-top:14px"><h3>Specs from Wikipedia generation infobox</h3>${dl([['Engines', (sp.engine||[]).map(e=>`<span class="tag">${esc(e)}</span>`).join('')],['Body styles',(sp.body_style||[]).map(e=>`<span class="tag">${esc(e)}</span>`).join('')],['Class',(sp.class||[]).map(esc).join(', ')]])}</section>` : ''}
  <section class="card panel" style="margin-top:14px"><h3>Source citations</h3><ul class="src-list">${refs.join('') || '<li class="muted">No source details recorded.</li>'}</ul>
  <p class="muted small" style="margin-bottom:0">Source names and retrieval dates are on the <a href="#/about">About the data</a> page.</p></section>`;
  const tm = document.getElementById('tmore');
  if (tm) tm.onclick = () => { document.getElementById('tb').innerHTML = trHtml(trimRows); tm.remove(); };
}

/* ---------- about ---------- */
async function renderAbout() {
  setTitle('About the data');
  const src = await (await fetch('data/sources.json')).json();
  $main.innerHTML = `<div class="crumbs"><a href="#/">Browse</a> › About the data</div><div class="prose"><h1>About the data</h1>
  <p>This is a browsable view of a database of US-market vehicles from ${IDX.minY} to ${IDX.maxY}: ${IDX.totals.makes} makes, ${IDX.totals.models.toLocaleString()} models and ${IDX.totals.years.toLocaleString()} model years, built only from public sources. Nothing is invented: every row cites at least one source, and a blank field means no source supported a value. Built ${esc(IDX.built)}.</p>
  <h2>Confidence</h2><ul>${Object.entries(CONF_HELP).map(([k,v]) => `<li>${cf(k)} ${esc(v.replace(/^[A-Za-z]+: /,''))}</li>`).join('')}</ul>
  <h2>Known gaps</h2><ul>
  <li>Trims and engines: EPA covers 1984 and later. Classic Car Database covers US makes 1950–75. Models from 1976–83 and imports before 1984 have engine and body lists from Wikipedia but no per-trim records.</li>
  <li>Many pre-1984 imports show worldwide model years because no source states their US-sale years; those rows are flagged in the “US market” note.</li>
  <li>The Classic Car Database lists the base engine of each series, not every option.</li></ul>
  <h2>Sources</h2><ul>${src.map(s => `<li><b>${esc(s.code)}</b> · <a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a><div class="muted small">${esc(s.notes || '')}</div></li>`).join('')}</ul>
  <h2>Download</h2><p><a href="data/car_library.csv" download>car_library.csv</a>, one row per make/model/year (about 5 MB).</p></div>`;
}
function notFound() { setTitle('Not found'); $main.innerHTML = '<div class="card empty"><h2>Not found</h2><a href="#/">Back to browse</a></div>'; }

/* ---------- router ---------- */
let seq = 0;
async function route() {
  const my = ++seq; const {parts, q} = parseHash();
  try {
    await loadIndex();
    if (my !== seq) return;
    if (!parts.length) { renderHome(q); window.scrollTo(0, 0); }
    else if (parts[0] === 'make') { await renderMake(parts[1], q); window.scrollTo(0, 0); }
    else if (parts[0] === 'model') { const prevModel = $main.dataset.model; $main.dataset.model = parts[1] + '/' + parts[2]; await renderModel(parts[1], parts[2], parts[3]); if (prevModel !== $main.dataset.model) window.scrollTo(0, 0); }
    else if (parts[0] === 'about') { await renderAbout(); window.scrollTo(0, 0); }
    else notFound();
    if (parts[0] !== 'model') delete $main.dataset.model;
  } catch (e) {
    console.error(e);
    $main.innerHTML = `<div class="card empty"><h2>Something went wrong</h2><p>${esc(e.message)}</p><a href="#/">Back to browse</a></div>`;
  }
}
addEventListener('hashchange', route);
route();
document.addEventListener('keydown', e => {
  if (!/^\/?model/.test(location.hash.replace('#','')) || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  const sel = document.querySelector('.chip.sel'); if (!sel) return;
  const chips = [...document.querySelectorAll('.chip')], i = chips.indexOf(sel);
  const t = e.key === 'ArrowLeft' ? chips[i-1] : e.key === 'ArrowRight' ? chips[i+1] : null;
  if (t) { e.preventDefault(); location.hash = t.getAttribute('href'); }
});
})();
