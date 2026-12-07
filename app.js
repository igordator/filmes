'use strict';
/* =====================================================================
   FILMES — app (PWA)
   - Todo o texto que vem de fora é inserido como TEXTO (nunca como HTML),
     por isso não dá para injetar código através de títulos/descrições.
   - A segurança real está na base de dados (RLS) e nas Edge Functions.
   ===================================================================== */
(() => {
  // Não deixar a app ser embutida noutro site (proteção contra "clickjacking")
  if (window.top !== window.self) { document.body.textContent = ''; return; }

  const CFG = window.FILMES_CONFIG;
  const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'filmes-auth' },
  });

  const VERSION = '2.6.4';
  // Idioma escolhido neste dispositivo (app + títulos/descrições dos filmes)
  const LANG = (() => { try { const l = JSON.parse(localStorage.getItem('filmes.lang')); return l === 'en-US' ? 'en-US' : 'pt-PT'; } catch { return 'pt-PT'; } })();
  const LOCALE = LANG === 'en-US' ? 'en-GB' : 'pt-PT';
  // País escolhido neste dispositivo: estreias, cinemas, onde ver e festas
  const COUNTRY = (() => { try { const c = JSON.parse(localStorage.getItem('filmes.country')); return /^(PT|BR|ES|FR|GB|US|DE|IT)$/.test(c) ? c : 'PT'; } catch { return 'PT'; } })();
  const FEST = window.FILMES_FESTAS || null;
  const L = (pt, en) => (LANG === 'en-US' ? en : pt);
  const CTRY = (FEST && FEST.COUNTRIES[COUNTRY]) || { pt: 'Portugal', en: 'Portugal', inPt: 'em Portugal', inEn: 'in Portugal', ofPt: 'de Portugal', colors: ['#046a38', '#da291c'] };
  const countryIn = () => L(CTRY.inPt, CTRY.inEn);
  document.documentElement.lang = LANG === 'en-US' ? 'en' : 'pt-PT';
  const SAFE_PATH = /^\/[A-Za-z0-9_.-]+$/;
  const imgUrl = (p, size = 'w342') => (p && SAFE_PATH.test(p) ? `https://image.tmdb.org/t/p/${size}${p}` : null);

  const S = {
    uid: null, email: null,
    data: { members: [], profiles: [], pm: [], movies: [], ratings: [], proposals: [], votes: [] },
    news: { now_playing: [], upcoming: [], at: 0 },
    tab: 'inicio', listStatus: 'quero_ver', profileId: null, views: {}, channel: null,
    flushing: false, loading: false, reloadTimer: null, details: new Map(), started: false,
  };

  /* ------------------------------ utilidades ------------------------------ */
  const $ = (sel, root = document) => root.querySelector(sel);
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') el[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    const add = (c) => {
      if (c == null || c === false) return;
      if (Array.isArray(c)) c.forEach(add);
      else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    };
    kids.forEach(add);
    return el;
  }
  // Substitui o conteúdo de um elemento (aceita listas e ignora null)
  function fill(el, ...kids) {
    el.replaceChildren();
    const add = (c) => {
      if (c == null || c === false) return;
      if (Array.isArray(c)) c.forEach(add);
      else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    };
    kids.forEach(add);
    return el;
  }
  const K = (n) => `filmes.${n}.${S.uid}`;
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* cheio */ } };
  const year = (d) => (d ? String(d).slice(0, 4) : '');
  const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
  const fmtDay = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const fmtRuntime = (m) => (m ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}min` : '');
  // Tipos: 'movie' (filme) ou 'tv' (série) — a TMDB usa os mesmos números para os dois
  const mtOf = (x) => (x && x.media_type === 'tv' ? 'tv' : 'movie');
  const keyOf = (x) => `${mtOf(x)}:${x.tmdb_id ?? x.id}`;
  const sameItem = (a, b) => a.tmdb_id === b.tmdb_id && mtOf(a) === mtOf(b);
  const epText = (m) => (m && m.ep_number ? `T${m.ep_season || 1}·E${m.ep_number}${m.progress_s ? ` · ${fmtTime(m.progress_s)}` : ''}` : '');
  // Estados: quero_ver · a_ver (parei a meio) · visto · desisti (vi uma parte e não acabei)
  const toSeeGroup = (s) => s === 'quero_ver' || s === 'a_ver';
  const tabOf = (s) => (toSeeGroup(s) ? 'quero_ver' : 'visto');
  const fmtTime = (s) => {
    s = Math.max(0, Math.round(s || 0));
    const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60);
    return hh ? `${hh}h ${String(mm).padStart(2, '0')}min` : `${mm}min`;
  };
  const pctOf = (m) => (m.progress_s && m.runtime ? Math.min(100, Math.round((m.progress_s / (m.runtime * 60)) * 100)) : null);
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const online = () => navigator.onLine;
  const NO_EMAIL = '@filmes.local';   // contas só com nome de utilizador
  const hasRealEmail = (e) => !!e && !e.toLowerCase().endsWith(NO_EMAIL);
  const accountLabel = (e) => (hasRealEmail(e) ? e : (e || '').split('@')[0]);
  const isNetErr = (e) => !!e && (e.offline || /failed to fetch|networkerror|network request|load failed|fetch failed|sem liga/i.test(e.message || String(e)));

  function toast(msg, type = 'ok', ms = 3500) {
    const box = $('#toasts');
    if ([...box.children].some((x) => x.dataset.msg === msg && !x.classList.contains('out'))) return;   // sem repetidos
    while (box.children.length >= 3) box.firstChild.remove();                                           // no máximo 3
    const t = h('div', { class: `toast ${type}`, role: 'status' }, /^\p{Extended_Pictographic}/u.test(msg) ? null : h('span', { class: 'toast-ico' }, type === 'err' ? '⚠️' : type === 'warn' ? '💡' : '✨'), h('span', null, msg));
    t.dataset.msg = msg;
    box.append(t);
    setTimeout(() => t.classList.add('out'), ms);
    setTimeout(() => t.remove(), ms + 400);
  }
  // enquanto houver janelas abertas, a página por trás fica quieta (sem deslizar por baixo do dedo)
  let modalObs = null;
  function syncModalOpen() {
    const box = $('#modals');
    if (!box) return;
    if (!modalObs) { modalObs = new MutationObserver(syncModalOpen); modalObs.observe(box, { childList: true }); }
    document.documentElement.classList.toggle('modal-open', box.children.length > 0);
  }
  function modal(title, body, { wide = false, onClose, quietTitle = false } = {}) {
    const onKey = (e) => { if (e.key === 'Escape' && wrap === $('#modals').lastElementChild) close(); };   // Esc fecha só a de cima
    const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); if (onClose) onClose(); };
    const wrap = h('div', { class: 'modal-wrap', onclick: (e) => { if (e.target === wrap) close(); } },
      h('div', { class: `modal ${wide ? 'wide' : ''}`, role: 'dialog', 'aria-modal': 'true' },
        h('div', { class: 'modal-head' }, h('h2', null, title), h('button', { class: 'icon-btn', 'aria-label': 'Fechar', onclick: () => close() }, '✕')),
        h('div', { class: 'modal-body' }, body)));
    document.addEventListener('keydown', onKey);
    $('#modals').append(wrap);
    syncModalOpen();
    if (quietTitle) {                                              // o título só aparece no topo depois de passar o título grande (sem repetir)
      const box = wrap.firstChild;
      box.classList.add('quiet-head');
      box.addEventListener('scroll', () => { box.classList.toggle('scrolled', box.scrollTop > 4); box.classList.toggle('show-title', box.scrollTop > 110); }, { passive: true });
    }
    return close;
  }
  function confirmBox(text, okLabel = 'Confirmar', danger = false) {
    return new Promise((resolve) => {
      let answered = false;
      const done = (v) => { answered = true; close(); resolve(v); };
      const close = modal('Confirmar', [
        h('p', null, text),
        h('div', { class: 'row end' },
          h('button', { class: 'btn ghost', onclick: () => done(false) }, 'Cancelar'),
          h('button', { class: `btn ${danger ? 'danger' : ''}`, onclick: () => done(true) }, okLabel)),
      ], { onClose: () => { if (!answered) resolve(false); } });
    });
  }

  async function rpc(fn, args) {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(error.message);
    return data;
  }
  async function q(promise) {
    const { data, error } = await promise;
    if (error) { const e = new Error(error.message); e.code = error.code; throw e; }
    return data;
  }
  async function callFn(name, body) {
    const { data, error } = await sb.functions.invoke(name, { body });
    if (error) {
      if (error.name === 'FunctionsFetchError') { const e = new Error('Sem ligação'); e.offline = true; throw e; }
      let msg = 'Erro no servidor';
      try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch { /* sem corpo */ }
      throw new Error(msg);
    }
    return data;
  }

  /* --------------------------- dados e cache local --------------------------- */
  const D = () => S.data;
  const memberName = (uid) => { const m = D().members.find((x) => x.user_id === uid) || {}; return m.display_name || m.username || (uid === S.uid ? 'Eu' : 'Alguém'); };
  const profileById = (id) => D().profiles.find((p) => p.id === id);
  const profileMemberIds = (pid) => D().pm.filter((x) => x.profile_id === pid && x.accepted !== false).map((x) => x.user_id);
  const pendingMemberIds = (pid) => D().pm.filter((x) => x.profile_id === pid && x.accepted === false).map((x) => x.user_id);
  const isShared = (pid) => profileMemberIds(pid).length > 1;
  const curProfile = () => profileById(S.profileId);

  function saveCache() { lsSet(K('cache'), S.data); }
  function loadCache() {
    const c = lsGet(K('cache'), null);
    S.news = lsGet(K('news'), S.news);
    if (S.news.lang !== LANG || S.news.region !== COUNTRY) S.news = { now_playing: [], upcoming: [], popular: [], at: 0, lang: LANG, region: COUNTRY };
    if (!c) return false;
    S.data = Object.assign(S.data, c);
    return true;
  }

  // Fila de alterações feitas sem internet
  // leitura com memória (não volta a fazer JSON.parse para cada cartão); quem altera usa uma cópia nova
  let qMemo = { raw: undefined, obj: null };
  const getQueue = () => {
    let raw = null; try { raw = localStorage.getItem(K('queue')); } catch { /* sem storage */ }
    if (raw !== qMemo.raw || !qMemo.obj) qMemo = { raw, obj: lsGet(K('queue'), { batches: [], ratings: [] }) };
    return qMemo.obj;
  };
  const getQueueFresh = () => lsGet(K('queue'), { batches: [], ratings: [] });
  const setQueue = (qd) => { lsSet(K('queue'), qd); qMemo = { raw: undefined, obj: null }; };
  const queueSize = () => { const qd = getQueue(); return qd.batches.reduce((n, b) => n + b.ops.length, 0) + qd.ratings.length; };

  function summaryFor(op) {
    const t = op.title || (op.movie && op.movie.title) || 'filme';
    const at = op.ep_number ? ` em ${epText(op)}` : op.progress_s ? ` aos ${fmtTime(op.progress_s)}` : '';
    if (op.type === 'add') {
      if (op.status === 'a_ver') return `➕ Adicionar «${t}» — ⏸️ parei${at}`;
      if (op.status === 'desisti') return `➕ Adicionar «${t}» — 🚫 desisti${at}`;
      return `➕ Adicionar «${t}» a ${op.status === 'visto' ? 'Vistos' : 'Quero ver'}`;
    }
    if (op.type === 'status') {
      if (op.status === 'a_ver') return `⏸️ «${t}»: parei${at}`;
      if (op.status === 'desisti') return `🚫 Desistir de «${t}»${at}`;
      return op.status === 'visto' ? `✅ Marcar «${t}» como visto` : `↩️ Pôr «${t}» de volta em Quero ver`;
    }
    if (op.type === 'eps') return `📺 «${t}»: episódios vistos`;
    return `🗑️ Remover «${t}»`;
  }
  function queueOp(pid, op) {
    const qd = getQueueFresh();
    let b = qd.batches.find((x) => x.profile_id === pid);
    if (!b) { b = { profile_id: pid, batch_id: crypto.randomUUID(), made_at: op.at, ops: [] }; qd.batches.push(b); }
    const addIdx = b.ops.findIndex((o) => o.type === 'add' && sameItem(o, op));
    if (addIdx >= 0 && op.type === 'remove') {
      b.ops = b.ops.filter((o) => !sameItem(o, op));                  // adicionou e removeu offline → anula
    } else if (addIdx >= 0 && op.type === 'status') {
      Object.assign(b.ops[addIdx], { status: op.status, progress_s: op.progress_s ?? null, ep_season: op.ep_season ?? null, ep_number: op.ep_number ?? null });
      b.ops[addIdx].summary = summaryFor(b.ops[addIdx]);
    } else {
      b.ops = b.ops.filter((o) => !(sameItem(o, op) && ((o.type === 'status' && op.type !== 'add' && op.type !== 'eps') || (o.type === 'eps' && op.type === 'eps'))));
      b.ops.push(op);
    }
    qd.batches = qd.batches.filter((x) => x.ops.length);
    setQueue(qd);
  }

  // Títulos, descrições, géneros E POSTERS dos filmes/séries das listas no idioma escolhido (guardados neste dispositivo)
  const LOC_KEY = `filmes.loc2.${LANG}`;
  try { localStorage.removeItem(`filmes.loc.${LANG}`); } catch { /* versão antiga, sem posters */ }
  let LOC = lsGet(LOC_KEY, {});
  const locMissing = new Set();
  function localize(m) {
    const k = keyOf(m), l = LOC[k];
    if (!l) { if (online()) { locMissing.add(k); scheduleLocalize(); } return m; }
    return { ...m, title: l.title || m.title, overview: l.overview || m.overview, genres: (l.genres && l.genres.length) ? l.genres : m.genres,
      poster_path: l.poster_path || m.poster_path, backdrop_path: l.backdrop_path || m.backdrop_path };
  }
  function scheduleLocalize() {
    if (S.locTimer || Date.now() - (S.locFailAt || 0) < 5 * 60e3) return;
    S.locTimer = setTimeout(async () => {
      S.locTimer = null;
      const ids = [...locMissing].filter((id) => !LOC[id]).slice(0, 60);
      locMissing.clear();
      if (!ids.length || !online()) return;
      try {
        const r = await callFn('tmdb', { lang: LANG, region: COUNTRY, action: 'localize', ids });
        for (const id of ids) LOC[id] = (r.items || {})[id] || { title: '', overview: '', genres: [], poster_path: null, backdrop_path: null };
        lsSet(LOC_KEY, LOC);
        S.locRev = (S.locRev || 0) + 1;
        render();
      } catch { S.locFailAt = Date.now(); /* tenta daqui a 5 min */ }
    }, 300);
  }
  // Filmes de um perfil = servidor + alterações offline ainda por enviar
  let vmMemo = {};
  function viewMovies(pid) {
    getQueue();
    if (vmMemo.pid === pid && vmMemo.movies === D().movies && vmMemo.q === qMemo.raw && vmMemo.loc === S.locRev) return vmMemo.res.slice();
    const res = viewMoviesNow(pid);
    vmMemo = { pid, movies: D().movies, q: qMemo.raw, loc: S.locRev, res };
    return res.slice();
  }
  function viewMoviesNow(pid) {
    const map = new Map();
    for (const m of D().movies) if (m.profile_id === pid) map.set(keyOf(m), localize(m));
    for (const b of getQueue().batches) if (b.profile_id === pid) for (const op of b.ops) {
      const k = keyOf(op), cur = map.get(k);
      if (op.type === 'add' && !cur) {
        map.set(k, localize({ ...op.movie, id: `local-${k}`, tmdb_id: op.tmdb_id, media_type: mtOf(op), profile_id: pid,
          status: op.status, progress_s: op.progress_s ?? null, ep_season: op.ep_season ?? null, ep_number: op.ep_number ?? null,
          added_by: S.uid, added_at: op.at, pending: 'add' }));
      } else if (op.type === 'status' && cur) {
        Object.assign(cur, { status: op.status, progress_s: op.progress_s ?? null, ep_season: op.ep_season ?? null, ep_number: op.ep_number ?? null });
        cur.pending = cur.pending || 'status';
      }
      else if (op.type === 'remove' && cur) cur.pending = 'remove';
      else if (op.type === 'eps' && cur) { cur.eps_seen = op.eps_seen; cur.pending = cur.pending || 'status'; }
    }
    return [...map.values()];
  }
  const findInProfile = (tmdbId, pid = S.profileId, mt = 'movie') => viewMovies(pid).find((m) => m.tmdb_id === tmdbId && mtOf(m) === mt);

  let rIdx = { src: null, map: new Map() };
  function ratingsFor(m) {
    if (rIdx.src !== D().ratings) {
      const map = new Map();
      for (const r of D().ratings) { if (!map.has(r.movie_id)) map.set(r.movie_id, []); map.get(r.movie_id).push(r); }
      rIdx = { src: D().ratings, map };
    }
    const list = (rIdx.map.get(m.id) || []).map((r) => ({ ...r }));
    const qr = getQueue().ratings.find((r) => r.profile_id === m.profile_id && sameItem(r, m));
    if (qr) {
      const mine = list.find((r) => r.user_id === S.uid);
      if (mine) Object.assign(mine, { stars: qr.stars, note: qr.note, pending: true });
      else list.push({ user_id: S.uid, stars: qr.stars, note: qr.note, pending: true });
    }
    return list;
  }

  function cleanMovie(m) {
    const s = (x, n) => (typeof x === 'string' ? x.slice(0, n) : null);
    return {
      title: s(m.title, 300) || s(m.original_title, 300) || 'Sem título',
      original_title: s(m.original_title, 300),
      overview: s(m.overview, 5000),
      genres: Array.isArray(m.genres) ? m.genres.filter((g) => typeof g === 'string').slice(0, 10) : [],
      poster_path: m.poster_path && SAFE_PATH.test(m.poster_path) ? m.poster_path : null,
      backdrop_path: m.backdrop_path && SAFE_PATH.test(m.backdrop_path) ? m.backdrop_path : null,
      release_date: /^\d{4}-\d{2}-\d{2}$/.test(m.release_date || '') ? m.release_date : null,
      runtime: Number.isInteger(m.runtime) ? m.runtime : null,
      seasons: Number.isInteger(m.seasons) ? m.seasons : null,
      vote_average: typeof m.vote_average === 'number' ? Math.min(10, Math.round(m.vote_average * 10) / 10) : null,
    };
  }

  /* ------------------------- alterações (online/offline) ------------------------- */
  async function doOp(pid, op) {
    if (!pid) { toast('Cria ou escolhe uma lista primeiro.', 'warn'); return false; }
    op.at = new Date().toISOString();
    op.summary = summaryFor(op);
    if (online()) {
      try { await onlineOp(pid, op); await loadAll(); return true; }
      catch (e) { if (!isNetErr(e)) { toast(e.message, 'err'); return false; } }
    }
    queueOp(pid, op);
    toast(isShared(pid)
      ? '📴 Sem internet: guardado. Quando voltares a estar online, vai a votação.'
      : '📴 Sem internet: guardado. Sincroniza sozinho quando voltares a estar online.', 'warn', 5000);
    render();
    return true;
  }
  const progOf = (op) => (op.status === 'a_ver' || op.status === 'desisti') && Number.isFinite(op.progress_s) ? op.progress_s : null;
  const epOf = (op) => (mtOf(op) === 'tv' && (op.status === 'a_ver' || op.status === 'desisti') && Number.isInteger(op.ep_number)
    ? { ep_season: op.ep_season ?? 1, ep_number: op.ep_number } : { ep_season: null, ep_number: null });
  async function onlineOp(pid, op) {
    if (op.type === 'add') {
      const { error } = await sb.from('movies').insert({
        profile_id: pid, tmdb_id: op.tmdb_id, media_type: mtOf(op), status: op.status, progress_s: progOf(op), ...epOf(op),
        watched_at: tabOf(op.status) === 'visto' ? op.at : null, ...cleanMovie(op.movie),
      });
      if (error) throw new Error(error.code === '23505' ? (mtOf(op) === 'tv' ? 'Essa série já está nesta lista.' : 'Esse filme já está nesta lista.') : error.message);
    } else if (op.type === 'status') {
      await q(sb.from('movies').update({ status: op.status, progress_s: progOf(op), ...epOf(op), watched_at: tabOf(op.status) === 'visto' ? op.at : null })
        .eq('profile_id', pid).eq('media_type', mtOf(op)).eq('tmdb_id', op.tmdb_id));
    } else if (op.type === 'remove') {
      await q(sb.from('movies').delete().eq('profile_id', pid).eq('media_type', mtOf(op)).eq('tmdb_id', op.tmdb_id));
    } else if (op.type === 'eps') {
      await q(sb.from('movies').update({ eps_seen: op.eps_seen }).eq('profile_id', pid).eq('media_type', 'tv').eq('tmdb_id', op.tmdb_id));
    }
  }
  // prog = segundos (filme) ou { s: temporada, e: episódio } (série)
  const withProg = (op, p) => {
    if (op.status !== 'a_ver' && op.status !== 'desisti') return op;
    if (p && typeof p === 'object' && Number.isInteger(p.e)) return { ...op, ep_season: p.s ?? 1, ep_number: p.e, ...(Number.isFinite(p.t) && p.t > 0 ? { progress_s: Math.min(43200, Math.round(p.t)) } : {}) };
    return Number.isFinite(p) ? { ...op, progress_s: p } : op;
  };
  const addMovie = (item, status, prog) => doOp(S.profileId, withProg({ type: 'add', tmdb_id: item.tmdb_id ?? item.id, media_type: mtOf(item), status, title: item.title, movie: cleanMovie(item) }, prog));
  const setStatus = (m, status, prog) => doOp(m.profile_id, withProg({ type: 'status', tmdb_id: m.tmdb_id, media_type: mtOf(m), status, title: m.title }, prog));

  // Janela para escolher o tempo onde se parou (horas + minutos, com barra se soubermos a duração)
  function timeDialog({ title, intro, runtime, initial, optional }) {
    return new Promise((resolve) => {
      let answered = false;
      const maxMin = runtime ? Math.max(runtime + 30, 1) : 720;
      const ini = Math.round((initial || 0) / 60);
      const hI = h('input', { type: 'number', inputmode: 'numeric', min: '0', max: '12', value: String(Math.floor(ini / 60)), 'aria-label': 'Horas', class: 't-num' });
      const mI = h('input', { type: 'number', inputmode: 'numeric', min: '0', max: '59', value: String(ini % 60), 'aria-label': 'Minutos', class: 't-num' });
      const slider = runtime ? h('input', { type: 'range', min: '0', max: String(runtime), step: '1', value: String(Math.min(ini, runtime)), 'aria-label': 'Tempo do filme', class: 't-range' }) : null;
      const info = h('p', { class: 'muted small t-info' });
      const err = h('p', { class: 'err', hidden: true });
      const total = () => (parseInt(hI.value, 10) || 0) * 60 + (parseInt(mI.value, 10) || 0);
      const showInfo = () => {
        const t = total();
        info.textContent = runtime
          ? (t >= runtime ? `Já passou o fim do filme (${fmtRuntime(runtime)}).` : `${Math.round((t / runtime) * 100)}% do filme · faltam ${fmtTime((runtime - t) * 60)}`)
          : '';
      };
      const fromInputs = () => { err.hidden = true; if (slider) slider.value = String(Math.min(total(), runtime)); showInfo(); };
      hI.addEventListener('input', fromInputs); mI.addEventListener('input', fromInputs);
      if (slider) slider.addEventListener('input', () => { err.hidden = true; const v = +slider.value; hI.value = String(Math.floor(v / 60)); mI.value = String(v % 60); showInfo(); });
      const finish = (v) => { answered = true; close(); resolve(v); };
      const save = () => {
        const hh = parseInt(hI.value || '0', 10), mm = parseInt(mI.value || '0', 10);
        if (!(hh >= 0 && hh <= 12 && mm >= 0 && mm <= 59) || total() > maxMin) { err.hidden = false; err.textContent = 'Esse tempo não parece certo.'; return; }
        if (!optional && total() === 0) { err.hidden = false; err.textContent = 'Escreve até onde viste.'; return; }
        finish({ s: total() ? total() * 60 : null });
      };
      const close = modal(title, [
        intro ? h('p', null, intro) : null,
        h('div', { class: 't-row' }, hI, h('span', null, 'h'), mI, h('span', null, 'min')),
        slider, info, err,
        h('div', { class: 'row end wrap' },
          optional ? h('button', { class: 'btn ghost', onclick: () => finish({ s: null }) }, 'Sem tempo') : h('button', { class: 'btn ghost', onclick: () => finish(null) }, 'Cancelar'),
          h('button', { class: 'btn', onclick: save }, 'Guardar')),
      ], { onClose: () => { if (!answered) resolve(null); } });
      showInfo();
      setTimeout(() => (ini ? mI : hI).focus(), 50);
      [hI, mI].forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); }));
    });
  }
  // Série: em que temporada e episódio ficaste (usa a lista de temporadas da TMDB quando existe)
  function episodeDialog({ title, intro, seasonList, initial, optional }) {
    return new Promise((resolve) => {
      let answered = false;
      const list = (seasonList || []).filter((x) => x.n > 0);
      const sI = list.length
        ? h('select', { class: 't-sel', 'aria-label': 'Temporada' }, list.map((x) => h('option', { value: String(x.n) }, `${L('Temporada', 'Season')} ${x.n}`)))
        : h('input', { type: 'number', inputmode: 'numeric', min: '1', max: '200', class: 't-num', 'aria-label': 'Temporada' });
      const eI = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: '5000', class: 't-num', 'aria-label': 'Episódio' });
      const tI = h('input', { type: 'number', inputmode: 'numeric', min: '0', max: '600', class: 't-num', 'aria-label': L('Minuto (opcional)', 'Minute (optional)'), placeholder: '—' });
      if (initial && initial.t) tI.value = String(Math.round(initial.t / 60));
      sI.value = String((initial && initial.s) || (list[0] && list[0].n) || 1);
      eI.value = String((initial && initial.e) || 1);
      const info = h('p', { class: 'muted small t-info' });
      const err = h('p', { class: 'err', hidden: true });
      const eps = () => (list.find((x) => String(x.n) === sI.value) || {}).eps || null;
      const showInfo = () => { err.hidden = true; const n = eps(); info.textContent = n ? L(`Esta temporada tem ${n} episódios.`, `This season has ${n} episodes.`) : ''; eI.max = String(n || 5000); };
      sI.addEventListener('input', showInfo); sI.addEventListener('change', showInfo); eI.addEventListener('input', () => { err.hidden = true; });
      const finish = (v) => { answered = true; close(); resolve(v); };
      const save = () => {
        const s = parseInt(sI.value, 10), e = parseInt(eI.value, 10), n = eps();
        if (!(s >= 0 && s <= 200 && e >= 1 && e <= (n || 5000))) { err.hidden = false; err.textContent = n ? L(`O episódio tem de ser entre 1 e ${n}.`, `The episode must be between 1 and ${n}.`) : 'Esse episódio não parece certo.'; return; }
        const mins = parseInt(tI.value, 10);
        finish({ p: { s, e, ...(mins > 0 && mins <= 600 ? { t: mins * 60 } : {}) } });
      };
      const close = modal(title, [
        intro ? h('p', null, intro) : null,
        h('div', { class: 't-row' }, h('span', null, L('T', 'S')), sI, h('span', null, 'E'), eI),
        h('div', { class: 't-row' }, h('span', { class: 'muted' }, L('aos', 'at')), tI, h('span', { class: 'muted' }, L('min (opcional)', 'min (optional)'))),
        info, err,
        h('div', { class: 'row end wrap' },
          optional ? h('button', { class: 'btn ghost', onclick: () => finish({ p: null }) }, 'Sem episódio') : h('button', { class: 'btn ghost', onclick: () => finish(null) }, 'Cancelar'),
          h('button', { class: 'btn', onclick: save }, 'Guardar')),
      ], { onClose: () => { if (!answered) resolve(null); } });
      showInfo();
      setTimeout(() => eI.focus(), 50);
      eI.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
    });
  }
  // «Parei a meio» / «Desisti» — pergunta o tempo (filme) ou o episódio (série) e guarda
  async function stopAt(m, status, isNew) {
    if (mtOf(m) === 'tv') {
      const r = await episodeDialog(status === 'a_ver'
        ? { title: '📺 Onde vais na série?', intro: `Em que episódio de «${m.title}» paraste?`, seasonList: m.season_list, initial: m.ep_number ? { s: m.ep_season, e: m.ep_number, t: m.progress_s } : null }
        : { title: '🚫 Desisti desta série', intro: 'Até que episódio aguentaste? (opcional)', seasonList: m.season_list, initial: m.ep_number ? { s: m.ep_season, e: m.ep_number, t: m.progress_s } : null, optional: true });
      if (!r) return false;
      const ok = isNew ? await addMovie(m, status, r.p) : await setStatus(m, status, r.p);
      if (ok) toast(status === 'a_ver' ? `📺 Guardado: vais em ${epText({ ep_season: r.p.s, ep_number: r.p.e, progress_s: r.p.t })}` : '🚫 Marcado como «desisti»');
      return ok;
    }
    const r = await timeDialog(status === 'a_ver'
      ? { title: '⏸️ Parei a meio', intro: `Até onde viste «${m.title}»?`, runtime: m.runtime, initial: m.progress_s }
      : { title: '🚫 Desisti deste filme', intro: 'Até onde aguentaste? (opcional)', runtime: m.runtime, initial: m.progress_s, optional: true });
    if (!r) return false;
    const ok = isNew ? await addMovie(m, status, r.s) : await setStatus(m, status, r.s);
    if (ok) toast(status === 'a_ver' ? `⏸️ Guardado: paraste aos ${fmtTime(r.s)}` : '🚫 Marcado como «desisti»');
    return ok;
  }
  const removeMovie = (m) => doOp(m.profile_id, { type: 'remove', tmdb_id: m.tmdb_id, media_type: mtOf(m), title: m.title });

  // devolve true (guardada), 'offline' (fica na fila) ou false (erro); quiet = sem avisos (gravação automática)
  async function saveRating(m, stars, note, quiet = false) {
    note = (note || '').slice(0, 2000);
    if (online() && typeof m.id === 'number') {
      try {
        await q(sb.from('ratings').upsert({ movie_id: m.id, user_id: S.uid, stars: stars || null, note: note || null, updated_at: new Date().toISOString() }));
        await loadAll(); if (!quiet) toast('⭐ Avaliação guardada'); return true;
      } catch (e) { if (!isNetErr(e)) { toast(e.message, 'err'); return false; } }
    }
    const qd = getQueueFresh();
    qd.ratings = qd.ratings.filter((r) => !(r.profile_id === m.profile_id && sameItem(r, m)));
    qd.ratings.push({ profile_id: m.profile_id, tmdb_id: m.tmdb_id, media_type: mtOf(m), stars: stars || null, note: note || null, at: new Date().toISOString() });
    setQueue(qd);
    if (!quiet) toast('📴 Avaliação guardada — sincroniza quando estiveres online', 'warn');
    render();
    return 'offline';
  }

  // Enviar o que foi feito offline
  async function flushQueue() {
    if (S.flushing || !online() || !queueSize()) return;
    S.flushing = true;
    let proposed = 0, applied = 0;
    try {
      for (const b of getQueueFresh().batches) {
        const sentCount = b.ops.length;
        try {
          const res = await rpc('submit_offline_changes', { p_profile: b.profile_id, p_batch: b.batch_id, p_made_at: b.made_at, p_ops: b.ops });
          if (res === 'applied') applied += sentCount; else proposed += sentCount;
          dropSent(b.batch_id, sentCount);
        } catch (e) {
          if (isNetErr(e)) throw e;
          toast(`Não foi possível enviar alterações offline: ${e.message}`, 'err', 6000);
          dropSent(b.batch_id, sentCount);
        }
      }
      if (proposed || applied) await loadAll();
      const qd = getQueueFresh();
      const keep = [];
      for (const r of qd.ratings) {
        const m = D().movies.find((x) => x.profile_id === r.profile_id && sameItem(x, r));
        if (m) {
          try { await q(sb.from('ratings').upsert({ movie_id: m.id, user_id: S.uid, stars: r.stars, note: r.note, updated_at: r.at })); applied++; }
          catch (e) { if (isNetErr(e)) { keep.push(r); } }
        } else if (Date.now() - Date.parse(r.at) < 30 * 864e5) keep.push(r);   // o filme ainda está em votação
      }
      const qd2 = getQueueFresh(); qd2.ratings = keep; setQueue(qd2);
      if (proposed) toast(`🗳️ ${plural(proposed, 'alteração feita offline foi enviada', 'alterações feitas offline foram enviadas')} para votação`, 'ok', 5000);
      else if (applied) toast(`✅ ${plural(applied, 'alteração offline sincronizada', 'alterações offline sincronizadas')}`);
      await loadAll();
    } catch (e) {
      if (!isNetErr(e)) toast(e.message, 'err');
    } finally { S.flushing = false; render(); }
  }
  function dropSent(batchId, count) {
    const qd = getQueueFresh();
    const b = qd.batches.find((x) => x.batch_id === batchId);
    if (b) {
      b.ops = b.ops.slice(count);
      if (b.ops.length) { b.batch_id = crypto.randomUUID(); b.made_at = b.ops[0].at; }   // feitas durante o envio
    }
    qd.batches = qd.batches.filter((x) => x.ops.length);
    setQueue(qd);
  }

  // Junta pedidos: se já está a carregar, faz só mais UM carregamento no fim (em vez de vários seguidos)
  function loadAll() {
    if (S.loadingP) { S.loadAgain = true; return S.loadingP; }
    S.loadingP = loadAllNow().finally(() => {
      S.loadingP = null;
      if (S.loadAgain) { S.loadAgain = false; loadAll().catch(() => {}); }
    });
    return S.loadingP;
  }
  async function loadAllNow() {
    if (!online() || !S.uid) return;
    const acc = await rpc('my_access');
    if (!acc.member) { showNotMember(); return; }
    if (!acc.mfa_ok) { showMfa(acc); return; }
    if (!acc.device_ok) { ensureDevice(); return; }
    S.deviceId = acc.device_id; S.isAdmin = !!acc.is_admin; S.username = acc.username;
    syncTutorialState(!!acc.tutorial_done);
    rpc('my_list_invites').then((li) => { S.listInvites = li || []; renderBanner(); alertListInvites(); }).catch(() => {});
    const [members, profiles, pm, movies, ratings, proposals, votes, requests] = await Promise.all([
      q(sb.from('members').select('user_id,display_name,username')),
      q(sb.from('profiles').select('*').order('created_at')),
      q(sb.from('profile_members').select('profile_id,user_id,accepted')),
      q(sb.from('movies').select('*').order('added_at', { ascending: false })),
      q(sb.from('ratings').select('*')),
      q(sb.from('proposals').select('*').order('made_at', { ascending: false }).limit(300)),
      q(sb.from('proposal_votes').select('*')),
      q(sb.from('access_requests').select('id,device_name,code,status,created_at').eq('status', 'pending')),
    ]);
    S.data = { members, profiles, pm, movies, ratings, proposals, votes };
    saveCache();
    render();
    alertRequests(requests || []);
  }
  function scheduleReload() {
    clearTimeout(S.reloadTimer);
    S.reloadTimer = setTimeout(() => loadAll().catch((e) => { if (!isNetErr(e)) console.warn(e); }), 400);
  }
  function subscribeRealtime() {
    if (S.channel) sb.removeChannel(S.channel);
    S.channel = sb.channel('filmes-sync');
    for (const t of ['members', 'profiles', 'profile_members', 'movies', 'ratings', 'proposals', 'proposal_votes', 'access_requests', 'devices', 'security_events']) {
      S.channel.on('postgres_changes', { event: '*', schema: 'public', table: t }, scheduleReload);
    }
    S.channel.subscribe();
  }
  async function syncNow(first = false) {
    try {
      // garante uma sessão válida (renova o token se expirou enquanto estava offline)
      const { data: ss } = await sb.auth.getSession();
      if (!ss || !ss.session) { await sb.auth.signOut({ scope: 'local' }).catch(() => {}); return showLogin('A sessão expirou. Entra outra vez — as alterações offline continuam guardadas.'); }
      await flushQueue();
      await loadAll();
      if (first) await checkOnboarding();
      loadNews();
    } catch (e) { if (!isNetErr(e)) toast(e.message, 'err'); }
  }

  /* -------------------------------- novidades -------------------------------- */
  async function loadNews(force = false) {
    if (!online()) return;
    if (!force && S.news.lang === LANG && S.news.region === COUNTRY && S.news.now_playing.length && Date.now() - (S.news.at || 0) < 3 * 3600e3) return;
    try {
      const [a, b, c] = await Promise.all([callFn('tmdb', { lang: LANG, region: COUNTRY, action: 'list', kind: 'now_playing' }), callFn('tmdb', { lang: LANG, region: COUNTRY, action: 'list', kind: 'upcoming' }),
        callFn('tmdb', { lang: LANG, region: COUNTRY, action: 'list', kind: 'popular' }).catch(() => ({ results: [] }))]);
      S.news = { now_playing: a.results || [], upcoming: b.results || [], popular: c.results || [], at: Date.now(), lang: LANG, region: COUNTRY };
      lsSet(K('news'), S.news);
      if (lsGet(K('seen'), null) === null) lsSet(K('seen'), [...S.news.now_playing, ...S.news.upcoming].map((x) => x.id));
      render();
      if (force) toast('🆕 Novidades atualizadas');
    } catch (e) { if (!isNetErr(e)) toast(`Novidades: ${e.message}`, 'warn'); }
  }
  function unseenNewsCount() {
    const seen = new Set(lsGet(K('seen'), []));
    return new Set([...S.news.now_playing, ...S.news.upcoming].map((x) => x.id).filter((id) => !seen.has(id))).size;
  }
  function markNewsSeenSoon() {
    clearTimeout(S.seenTimer);
    S.seenTimer = setTimeout(() => {
      if (S.tab !== 'explorar') return;
      const seen = new Set(lsGet(K('seen'), []));
      [...S.news.now_playing, ...S.news.upcoming].forEach((x) => seen.add(x.id));
      lsSet(K('seen'), [...seen].slice(-3000));
      renderNav();
    }, 4000);
  }
  const pendingVotesCount = () => D().proposals.filter((p) => p.status === 'pending' && !D().votes.some((v) => v.proposal_id === p.id && v.user_id === S.uid)).length;

  /* ----------------------------- ecrãs de entrada ----------------------------- */
  function authScreen(...kids) {
    fill($('#app'), h('div', { class: 'auth' }, h('div', { class: 'auth-card' }, h('div', { class: 'brand big' }, '🎬 Filmes'), ...kids,
      h('button', { class: 'link muted small lang-switch', translate: 'no', onclick: () => setLang(LANG === 'en-US' ? 'pt-PT' : 'en-US') },
        LANG === 'en-US' ? '🌐 Português' : '🌐 English'))));
  }
  function showLogin(msg) {
    const email = h('input', { type: 'text', placeholder: 'Utilizador ou email', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true });
    const pass = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password', required: true });
    const btn = h('button', { class: 'btn full', type: 'submit' }, 'Entrar');
    const err = h('p', { class: 'err' }, msg || '');
    authScreen(
      h('form', { class: 'stack', onsubmit: async (e) => {
        e.preventDefault(); btn.disabled = true; err.textContent = '';
        try {
          const session = await secureLogin(email.value, pass.value);
          afterLogin(session);
        } catch (e2) {
          err.textContent = isNetErr(e2) ? 'Sem ligação à internet.' : e2.message;
          btn.disabled = false;
        }
      } }, email, pass, btn, err),
      h('button', { class: 'btn ghost full', type: 'button', onclick: showSignup }, '🎟️ Tenho um convite'),
      h('p', { class: 'muted small center' }, '🔒 Só quem foi convidado consegue entrar.'));
    email.focus();
  }
  // Entrar SEMPRE pela função "login" do servidor (conta tentativas erradas e bloqueia temporariamente)
  async function secureLogin(user, password) {
    const r = await callFn('login', { username: user.trim().toLowerCase(), password });
    const { data, error } = await sb.auth.setSession({ access_token: r.session.access_token, refresh_token: r.session.refresh_token });
    if (error || !data.session) throw new Error('Não foi possível iniciar a sessão. Tenta outra vez.');
    return data.session;
  }
  function showSignup() {
    const code = h('input', { placeholder: 'Código do convite (ex.: K7QP-2MXA-9TRE)', autocapitalize: 'characters', spellcheck: 'false', maxlength: '20', required: true, class: 'mono' });
    const name = h('input', { placeholder: 'O teu nome (ex.: Rui)', maxlength: '40', autocomplete: 'given-name', required: true });
    const user = h('input', { placeholder: 'Nome de utilizador (para entrar)', autocapitalize: 'none', spellcheck: 'false', maxlength: '30', autocomplete: 'username', required: true });
    const p1 = h('input', { type: 'password', placeholder: 'Password (mín. 10 caracteres)', autocomplete: 'new-password', required: true });
    const p2 = h('input', { type: 'password', placeholder: 'Repetir password', autocomplete: 'new-password', required: true });
    const meter = h('div', { class: 'meter' }, h('i'));
    const hint = h('p', { class: 'muted tiny' }, 'Usa 10+ caracteres e mistura letras, números ou símbolos. Uma frase também serve: "pipocas-no-sofa-2026".');
    const err = h('p', { class: 'err' });
    const btn = h('button', { class: 'btn full', type: 'submit' }, 'Criar conta');
    const strength = (pw) => {
      let sc = 0; if (pw.length >= 10) sc++; if (pw.length >= 14) sc++;
      sc += [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length - 1;
      return Math.max(0, Math.min(4, sc));
    };
    p1.addEventListener('input', () => { const v = strength(p1.value); meter.dataset.s = String(v); });
    user.addEventListener('input', () => { user.value = user.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''); });
    code.addEventListener('input', () => { code.value = code.value.toUpperCase(); });
    authScreen(
      h('h2', { class: 'center' }, '🎟️ Criar conta com convite'),
      h('form', { class: 'stack', onsubmit: async (e) => {
        e.preventDefault(); err.textContent = '';
        if (p1.value !== p2.value) { err.textContent = 'As passwords não são iguais.'; return; }
        if (!online()) { err.textContent = 'Precisas de internet.'; return; }
        btn.disabled = true;
        try {
          const r = await callFn('signup', { code: code.value, username: user.value, display_name: name.value, password: p1.value });
          toast('🎉 Conta criada! A entrar…');
          try { afterLogin(await secureLogin(r.username, p1.value)); }
          catch { showLogin('Conta criada. Entra com o teu nome de utilizador.'); }
        } catch (e2) { err.textContent = e2.message; btn.disabled = false; }
      } }, code, name, user, p1, meter, p2, hint, btn, err),
      h('button', { class: 'link muted', type: 'button', onclick: () => showLogin() }, '← Já tenho conta'));
    code.focus();
  }
  function showNotMember() {
    authScreen(h('p', null, 'Esta conta ainda não tem acesso à app.'),
      h('p', { class: 'muted small' }, 'Quem gere a app tem de correr o passo "dar acesso às contas" no Supabase.'),
      h('button', { class: 'btn ghost full', onclick: logout }, 'Sair'));
  }
  async function showMfa(acc = {}) {
    let totps = [];
    try { const { data } = await sb.auth.mfa.listFactors(); totps = (data && data.totp) || []; } catch { /* sem fatores */ }
    const canEmail = !!acc.mfa_email && hasRealEmail(S.email);
    let mode = totps.length ? 'totp' : 'email';
    const err = h('p', { class: 'err' });
    const info = h('p', { class: 'muted' });
    const code = h('input', { class: 'code-input', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: '000000', 'aria-label': 'Código de 6 dígitos' });
    const go = h('button', { class: 'btn full', type: 'submit' }, 'Confirmar');
    const sendBtn = h('button', { class: 'btn ghost full', type: 'button', onclick: sendEmail }, '📧 Enviar código para o email');
    const switchBtn = h('button', { class: 'link', type: 'button', onclick: () => { mode = mode === 'totp' ? 'email' : 'totp'; draw(); } });
    function draw() {
      err.textContent = '';
      if (mode === 'totp') {
        info.textContent = '📱 Abre a app autenticadora e escreve o código de 6 dígitos de «Filmes».';
        sendBtn.hidden = true; switchBtn.textContent = 'Prefiro receber um código por email';
      } else {
        info.textContent = '📧 Carrega no botão para receberes um código no teu email (vê também o spam).';
        sendBtn.hidden = false; switchBtn.textContent = 'Usar a app autenticadora';
      }
      switchBtn.hidden = !(totps.length && canEmail);
    }
    async function sendEmail() {
      sendBtn.disabled = true; err.textContent = '';
      try {
        const r = await callFn('email-code', { action: 'send' });
        info.textContent = `📧 Enviámos um código para ${r.to}. Expira em 10 minutos — vê também o spam.`;
        code.focus();
        let s = 60;
        const t = setInterval(() => { s--; sendBtn.textContent = `Reenviar (${s}s)`; if (s <= 0) { clearInterval(t); sendBtn.disabled = false; sendBtn.textContent = '📧 Reenviar código'; } }, 1000);
      } catch (e) { err.textContent = e.message; sendBtn.disabled = false; }
    }
    async function submit(e) {
      e.preventDefault();
      const c = code.value.replace(/\s/g, '');
      if (!/^\d{6}$/.test(c)) { err.textContent = 'O código tem 6 dígitos.'; return; }
      go.disabled = true; err.textContent = '';
      try {
        if (mode === 'totp') {
          let ok = false;
          for (const f of totps) { const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code: c }); if (!error) { ok = true; break; } }
          if (!ok) throw new Error('Código errado. Confirma que a hora do telemóvel está certa e tenta de novo.');
        } else {
          await callFn('email-code', { action: 'verify', code: c });
        }
        const { data } = await sb.auth.getSession();
        afterLogin(data.session);
      } catch (e2) { err.textContent = e2.message; go.disabled = false; }
    }
    authScreen(h('h2', { class: 'center' }, '🔐 Verificação em 2 passos'), info,
      h('form', { class: 'stack', onsubmit: submit }, sendBtn, code, go, err), switchBtn,
      h('button', { class: 'link muted', type: 'button', onclick: logout }, 'Sair'));
    draw();
    code.focus();
  }

  async function afterLogin(session) {
    if (!session) return showLogin();
    S.uid = session.user.id; S.email = session.user.email;
    if (!online()) { if (loadCache()) return enterApp(); return authScreen(h('p', null, '📴 Sem internet. Liga-te uma primeira vez para carregar os teus filmes.')); }
    let acc;
    try { acc = await rpc('my_access'); }
    catch (e) {
      if (isNetErr(e) && loadCache()) return enterApp();
      if (/jwt|token|session/i.test(e.message)) { await sb.auth.signOut({ scope: 'local' }); return showLogin('A sessão expirou. Entra outra vez.'); }
      return showLogin(e.message);
    }
    if (!acc.member) return showNotMember();
    if (!acc.mfa_ok) return showMfa(acc);
    if (!acc.device_ok) return ensureDevice();
    S.deviceId = acc.device_id; S.isAdmin = !!acc.is_admin; S.username = acc.username;
    enterApp();
  }

  /* --------------------------- aprovação de dispositivos --------------------------- */
  // Cada dispositivo guarda um segredo aleatório (nunca sai daqui em claro, a não ser para o servidor o reconhecer).
  function deviceToken() {
    const k = `filmes.devtoken.${S.uid}`;
    let t = lsGet(k, null);
    if (!t || typeof t !== 'string' || t.length < 32) {
      const b = new Uint8Array(32); crypto.getRandomValues(b);
      t = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
      lsSet(k, t);
    }
    return t;
  }
  function deviceName() {
    const ua = navigator.userAgent;
    const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
      : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Dispositivo';
    const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
      : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    const app = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches ? 'App' : br;
    return `${app} · ${os}`;
  }
  async function ensureDevice(pair) {
    if (S.ensuring) return;
    S.ensuring = true;
    try {
      const res = await rpc('register_device', { p_token: deviceToken(), p_name: deviceName(), p_pair: pair || null });
      if (res.status === 'bad_pair') { S.ensuring = false; return showPairError(res.error); }
      if (res.status === 'approved') {
        const { data } = await sb.auth.getSession();
        S.ensuring = false;
        return afterLogin(data.session);
      }
      showPending(res);
    } catch (e) {
      if (/^BLOQUEADO:/.test(e.message)) {
        authScreen(h('div', { class: 'pending-ico' }, '⛔'), h('h2', { class: 'center' }, 'Dispositivo bloqueado'),
          h('p', { class: 'center' }, 'O dono desta conta recusou a entrada a partir deste dispositivo.'),
          h('p', { class: 'center muted small' }, 'Se és tu: num dispositivo já aprovado, ⚙️ Definições → Dispositivos → «Limpar bloqueios», ou cria lá um código e escreve-o aqui.'),
          pairForm(), h('button', { class: 'btn ghost full', onclick: logout }, 'Sair'));
      } else {
        authScreen(h('div', { class: 'pending-ico' }, '⏳'), h('p', { class: 'center' }, e.message),
          pairForm(), h('button', { class: 'btn ghost full', onclick: logout }, 'Sair'));
      }
    } finally { S.ensuring = false; }
  }
  // Caixa "Tenho um código de emparelhamento"
  function pairForm() {
    const inp = h('input', { class: 'code-input pair', placeholder: 'XXXX-XXXX', maxlength: '9', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Código de emparelhamento' });
    inp.addEventListener('input', () => { inp.value = inp.value.toUpperCase(); });
    return h('details', { class: 'pair-box' }, h('summary', null, '🔑 Tenho um código de emparelhamento'),
      h('p', { class: 'muted small' }, 'Num dispositivo já aprovado: ⚙️ Definições → Dispositivos → «Adicionar dispositivo». Escreve aqui o código que aparecer.'),
      h('form', { class: 'stack', onsubmit: (e) => { e.preventDefault(); clearInterval(S.pendingTimer); ensureDevice(inp.value.trim()); } },
        inp, h('button', { class: 'btn full', type: 'submit' }, 'Entrar com o código')));
  }
  function showPairError(msg) {
    authScreen(h('div', { class: 'pending-ico' }, '🔑'), h('p', { class: 'center err' }, msg), pairForm(),
      h('button', { class: 'btn ghost full', onclick: () => ensureDevice() }, 'Voltar'), h('button', { class: 'link muted', onclick: logout }, 'Sair'));
    const d = document.querySelector('.pair-box'); if (d) d.open = true;
  }
  function showPending(res) {
    clearInterval(S.pendingTimer);
    const status = h('p', { class: 'muted center small' }, 'À espera de aprovação…');
    authScreen(
      h('div', { class: 'pending-ico' }, '🛡️'),
      h('h2', { class: 'center' }, 'Novo dispositivo'),
      h('p', { class: 'center' }, 'Para tua segurança, abre a app num dispositivo onde já tenhas entrado e toca no ', h('strong', null, 'número certo'), '.'),
      h('div', { class: 'pair-code', 'aria-label': 'Código de confirmação' }, String(res.code)),
      h('p', { class: 'muted center small' }, 'No outro dispositivo vão aparecer 3 números: toca neste.'),
      status,
      h('div', { class: 'spinner' }),
      pairForm(),
      h('details', { class: 'small muted' }, h('summary', null, 'Perdeste todos os teus dispositivos?'),
        h('p', null, 'Quem gere a app pode repor os dispositivos da tua conta no Supabase (ficheiro 05-repor-dispositivos.sql). Se tiveres a verificação em 2 passos ligada, entrar com o código também aprova este dispositivo.')),
      h('button', { class: 'link muted', type: 'button', onclick: () => { clearInterval(S.pendingTimer); logout(); } }, 'Cancelar e sair'));
    S.pendingTimer = setInterval(async () => {
      if (!online()) { status.textContent = '📴 Sem internet…'; return; }
      try {
        const acc = await rpc('my_access');
        if (acc.device_ok) { clearInterval(S.pendingTimer); toast('✅ Dispositivo aprovado'); const { data } = await sb.auth.getSession(); return afterLogin(data.session); }
        const r = acc.request || {};
        if (r.status === 'rejected') {
          clearInterval(S.pendingTimer);
          authScreen(h('div', { class: 'pending-ico' }, '⛔'), h('h2', { class: 'center' }, 'Entrada recusada'),
            h('p', { class: 'center muted' }, 'A entrada neste dispositivo foi recusada.'),
            h('button', { class: 'btn ghost full', onclick: logout }, 'Sair'));
        } else if (r.status === 'pending') status.textContent = `À espera de aprovação… (código ${r.code})`;
        else { clearInterval(S.pendingTimer); ensureDevice(); }   // pedido expirou → cria outro
      } catch (e) { if (!isNetErr(e)) status.textContent = e.message; }
    }, 3000);
  }
  // Convites de listas: só passas a ver a lista depois de aceitares
  function alertListInvites(force = false) {
    const list = S.listInvites || [];
    S.invShown = S.invShown || new Set();
    const fresh = list.filter((i) => force || !S.invShown.has(i.profile_id));
    if (!fresh.length || document.querySelector('.modal.inv')) return;
    fresh.forEach((i) => S.invShown.add(i.profile_id));
    const body = h('div', { class: 'stack' });
    const draw = () => {
      const cur = S.listInvites || [];
      if (!cur.length) { close(); return; }
      fill(body, h('p', { class: 'muted small' }, 'Só passas a ver uma lista partilhada depois de a aceitares.'),
        cur.map((i) => h('div', { class: 'inv-row', style: { '--c': i.color } },
          h('div', null, h('div', { class: 'dev-name' }, `${i.emoji} ${i.name}`), h('div', { class: 'muted small' }, `${i.from} quer partilhar esta lista contigo`)),
          h('div', { class: 'row' },
            h('button', { class: 'btn small ghost', onclick: () => answer(i, false) }, 'Recusar'),
            h('button', { class: 'btn small', onclick: () => answer(i, true) }, 'Aceitar')))));
    };
    const answer = async (i, ok) => {
      try {
        await rpc('respond_list_invite', { p_profile: i.profile_id, p_accept: ok });
        S.listInvites = (S.listInvites || []).filter((x) => x.profile_id !== i.profile_id);
        toast(ok ? `✅ Agora vês «${i.name}»` : 'Convite recusado');
        if (ok) { S.profileId = i.profile_id; lsSet(K('profile'), i.profile_id); }
        draw(); renderBanner(); await loadAll();
      } catch (e) { toast(e.message, 'err'); }
    };
    const close = modal('📨 Convites para listas', body);
    document.querySelector('#modals .modal-wrap:last-child .modal').classList.add('inv');
    draw();
  }
  // Nos dispositivos já aprovados: "Alguém está a tentar entrar na tua conta"
  function alertRequests(list) {
    S.alerted = S.alerted || new Set();
    for (const r of list) {
      if (S.alerted.has(r.id)) continue;
      if (Date.now() - Date.parse(r.created_at) > 15 * 60e3) continue;
      S.alerted.add(r.id);
      const answer = async (ok, code) => {
        try {
          const res = await rpc('approve_request', { p_id: r.id, p_approve: ok, p_code: code ?? null });
          close();
          if (res === 'approved') toast(`✅ «${r.device_name}» aprovado`);
          else if (res === 'expired') toast('O pedido já tinha expirado.', 'warn');
          else if (res === 'wrong_code') { toast('⛔ Número errado — esse dispositivo foi recusado e bloqueado 24 h', 'warn', 6000); securityHint(true); }
          else { toast('⛔ Entrada recusada — esse dispositivo e a ligação dele ficam bloqueados 24 h', 'ok', 5000); securityHint(false); }
          if (S.views.definicoes) S.views.definicoes.update();
        } catch (e) { toast(e.message, 'err'); }
      };
      // 3 números: o certo + 2 diferentes, por ordem aleatória
      const opts = [r.code];
      while (opts.length < 3) { const n = 10 + Math.floor(Math.random() * 90); if (!opts.includes(n)) opts.push(n); }
      opts.sort(() => Math.random() - 0.5);
      const close = modal('🛡️ Novo dispositivo', h('div', { class: 'stack center' },
        h('p', null, 'Alguém está a tentar entrar na ', h('strong', null, 'tua conta'), ' num dispositivo novo:'),
        h('div', { class: 'dev-card' }, h('div', { class: 'dev-name center' }, `💻 ${r.device_name}`), h('div', { class: 'muted small' }, fmtDate(r.created_at))),
        h('p', null, h('strong', null, 'Foste tu?'), ' Então toca no número que aparece no ecrã do dispositivo novo:'),
        h('div', { class: 'num-pick' }, opts.map((n) => h('button', { class: 'num-btn', onclick: () => answer(true, n) }, String(n)))),
        h('p', { class: 'muted tiny' }, 'Escolher o número errado recusa o pedido.'),
        h('button', { class: 'btn danger full', onclick: () => answer(false) }, '⛔ Não fui eu — bloquear')));
    }
  }
  function securityHint(wrong) {
    modal('🔐 Protege a tua conta', h('div', { class: 'stack' },
      h('p', null, wrong ? 'Escolheste um número diferente do que aparecia no outro ecrã, por isso recusámos a entrada.' : 'Recusámos a entrada e expulsámos esse dispositivo.'),
      h('p', null, 'Esse dispositivo e a ligação dele ficam bloqueados 24 h; os teus dispositivos continuam a funcionar (para adicionar um novo, usa um código de emparelhamento). ',
        h('strong', null, 'Se não foste tu, alguém sabe a tua password: muda-a já'), ' e liga a verificação em 2 passos.'),
      h('button', { class: 'btn', onclick: () => { document.querySelector('.modal-wrap:last-child .icon-btn').click(); go('definicoes'); } }, 'Ir às Definições')));
  }

  async function logout() {
    const n = S.uid ? queueSize() : 0;
    if (n && !(await confirmBox(`Tens ${plural(n, 'alteração offline', 'alterações offline')} por enviar. Se saíres agora, perdem-se. Sair mesmo assim?`, 'Sair', true))) return;
    try { await sb.auth.signOut({ scope: 'local' }); } catch { /* offline */ }
    if (S.uid) for (const k of ['cache', 'queue', 'news', 'seen', 'profile', 'details']) localStorage.removeItem(K(k));
    location.reload();
  }

  /* ---------------------------------- app ---------------------------------- */
  const TABS = [
    ['inicio', '🏠', 'Início'], ['lista', '🍿', 'Lista'], ['explorar', '🧭', 'Explorar'],
    ['votacoes', '🗳️', 'Votações'], ['definicoes', '⚙️', 'Conta'],
  ];
  // Ir para um separador (e, na Lista, para "Quero ver" ou "Vistos")
  function go(tab, status) {
    S.tab = tab;
    if (status) S.listStatus = status;
    render('nav');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function enterApp() {
    fill($('#app'), h('div', { id: 'shell' },
      h('header', { class: 'top' },
        h('div', { class: 'brand' }, '🎬 Filmes'),
        h('div', { id: 'profiles', class: 'profiles' }),
        h('span', { id: 'net', class: 'net' })),
      h('div', { id: 'banner' }),
      h('nav', { id: 'tabs', class: 'tabs' }),
      h('main', { id: 'view' })));
    applyFestaHeader();
    loadCache();
    S.profileId = lsGet(K('profile'), null);
    S.views = {};
    render('nav');
    if (online()) syncNow(true);
    if (S.started) return;
    S.started = true;
    // atalho de teclado: «/» vai à pesquisa (a da Lista se estiveres na Lista; senão a do Explorar)
    document.addEventListener('keydown', (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || $('.modal-wrap')) return;
      if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      const here = $('#view input[type="search"]');
      if (here) { here.focus(); here.select(); return; }
      go('explorar');
      requestAnimationFrame(() => { const i = $('#view input[type="search"]'); if (i) i.focus(); });
    });
    subscribeRealtime();
    window.addEventListener('online', () => { toast('🌐 De volta online — a sincronizar…'); render(); subscribeRealtime(); syncNow(); });
    window.addEventListener('offline', () => { toast('📴 Sem internet. Podes continuar a mexer — fica tudo guardado.', 'warn', 5000); render(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && online()) syncNow(); });
    setInterval(() => { if (document.visibilityState === 'visible' && online()) flushQueue(); }, 30000);
  }
  async function checkOnboarding() {
    const me = D().members.find((m) => m.user_id === S.uid);
    if (me && !me.display_name) await askName();
    if (!D().profiles.length) profileDialog(null, true);
    maybeTour();
  }

  /* -------------------------------- tutorial -------------------------------- */
  // Mostra-se uma vez por conta (fica guardado no servidor → não volta a aparecer em nenhum dispositivo)
  const TOUR = [
    { t: '🎬 Bem-vindo à Filmes!', d: 'Um passeio rápido pelo essencial — menos de um minuto. Podes saltar quando quiseres.' },
    { el: '#profiles', t: '📚 As tuas listas', d: 'Cada lista tem os filmes que queres ver e os que já viste. Toca numa para mudar de lista; ＋ Lista cria outra. 👥 quer dizer que é partilhada.' },
    { el: '#tabs [data-tab="explorar"]', t: '🧭 Explorar', d: 'Filmes nos cinemas, estreias e populares. Pesquisa em qualquer língua (até com erros), filtra por género e vê o trailer.' },
    { el: '#tabs [data-tab="lista"]', t: '🍿 Lista', d: 'Os filmes da lista escolhida. O ✓ num poster marca como visto e o 🎲 escolhe um ao calhas quando não se decidem.' },
    { el: '#profiles .chip.on', t: '👥 Partilhar com alguém', d: 'Na Lista, toca no ✏️ e escreve o nome de utilizador da outra pessoa. Ela aceita o convite e passam a mexer os dois na mesma lista.' },
    { el: '#net', t: '📴 Também funciona sem internet', d: 'O que fizeres offline fica guardado e sincroniza sozinho. Numa lista partilhada vai a votação: todos têm de aprovar ✅ e basta um ❌ para recusar.' },
    { el: '#tabs [data-tab="definicoes"]', t: '🛡️ Conta e segurança', d: 'Verificação em 2 passos, dispositivos, idioma 🌐 e convites. Se te pedirem para aprovar um dispositivo que não é teu, toca em «Não fui eu».' },
    { t: '✅ Já está!', d: 'Bons filmes 🍿 Podes rever este tutorial em Conta → App → «Ver tutorial».' },
  ];
  function syncTutorialState(serverDone) {
    S.tutorialDone = serverDone || !!lsGet(K('tutorial'), false);
    // feito offline e ainda não guardado na conta → guarda agora
    if (!serverDone && lsGet(K('tutorial'), false)) rpc('mark_tutorial_done').catch(() => {});
    if (serverDone) lsSet(K('tutorial'), true);
  }
  function maybeTour() {
    if (S.tutorialDone || lsGet(K('tutorial'), false) || S.tourWaiting) return;
    S.tourWaiting = true;
    let tries = 0;
    const wait = () => {
      if (S.tutorialDone || document.querySelector('.tour')) { S.tourWaiting = false; return; }
      // espera que não haja janelas abertas (nome, primeira lista, aprovações…) e que a app esteja no ecrã
      if ($('#modals').children.length || !document.querySelector('#tabs .tab') || document.hidden) {
        if (++tries < 300) setTimeout(wait, 700); else S.tourWaiting = false;
        return;
      }
      S.tourWaiting = false;
      startTour();
    };
    setTimeout(wait, 800);
  }
  function startTour({ manual = false } = {}) {
    if (document.querySelector('.tour')) return;
    let i = 0;
    const spot = h('div', { class: 'tour-spot' });
    const title = h('h3', { id: 'tour-title' });
    const text = h('p');
    const count = h('span', { class: 'tour-count' });
    const dots = h('div', { class: 'tour-dots', 'aria-hidden': 'true' }, ...TOUR.map(() => h('i')));
    const prev = h('button', { class: 'btn ghost small', type: 'button', onclick: () => show(i - 1) }, '← Anterior');
    const next = h('button', { class: 'btn small', type: 'button', onclick: () => (i < TOUR.length - 1 ? show(i + 1) : finish()) }, 'Seguinte →');
    const skipBtn = h('button', { class: 'link muted small tour-skip', type: 'button', onclick: () => finish() }, 'Saltar tutorial');
    const card = h('div', { class: 'tour-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tour-title' },
      h('div', { class: 'tour-top' }, count, skipBtn), title, text,
      h('div', { class: 'tour-foot' }, dots, h('div', { class: 'tour-btns' }, prev, next)));
    const root = h('div', { class: 'tour' }, spot, card);
    const place = () => {
      const s = TOUR[i];
      const el = s.el ? document.querySelector(s.el) : null;
      const r0 = el ? el.getBoundingClientRect() : null;
      const ok = r0 && r0.width > 0 && r0.height > 0 && r0.bottom > 0 && r0.top < innerHeight;
      root.classList.toggle('center', !ok);
      if (!ok) { spot.removeAttribute('style'); card.removeAttribute('style'); return; }
      const pad = 6, m = 10;
      const r = { left: Math.max(m, r0.left - pad), top: Math.max(m, r0.top - pad), right: Math.min(innerWidth - m, r0.right + pad), bottom: Math.min(innerHeight - m, r0.bottom + pad) };
      Object.assign(spot.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.right - r.left}px`, height: `${r.bottom - r.top}px` });
      const cw = Math.min(360, innerWidth - 24);
      card.style.width = `${cw}px`;
      const ch = card.offsetHeight;
      let top = r.bottom + 12;
      if (top + ch > innerHeight - 12) top = r.top - 12 - ch;
      top = Math.max(12, Math.min(top, innerHeight - ch - 12));
      const left = Math.min(Math.max(12, (r.left + r.right) / 2 - cw / 2), innerWidth - cw - 12);
      Object.assign(card.style, { top: `${top}px`, left: `${left}px` });
    };
    const show = (n) => {
      i = Math.max(0, Math.min(TOUR.length - 1, n));
      const s = TOUR[i];
      title.textContent = s.t; text.textContent = s.d;
      count.textContent = `${i + 1} / ${TOUR.length}`;
      [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i));
      prev.hidden = i === 0;
      next.textContent = i === TOUR.length - 1 ? 'Começar 🎬' : i === 0 ? 'Vamos lá →' : 'Seguinte →';
      skipBtn.hidden = i === TOUR.length - 1;
      card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
      place();
      next.focus({ preventScroll: true });
    };
    const onKey = (e) => {
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight') next.click();
      else if (e.key === 'ArrowLeft' && i > 0) show(i - 1);
    };
    const onResize = () => place();
    const finish = () => {
      root.remove();
      document.removeEventListener('keydown', onKey);
      removeEventListener('resize', onResize);
      removeEventListener('scroll', onResize, true);
      S.tutorialDone = true;
      lsSet(K('tutorial'), true);
      if (!manual && online()) rpc('mark_tutorial_done').catch(() => {});
    };
    document.addEventListener('keydown', onKey);
    addEventListener('resize', onResize);
    addEventListener('scroll', onResize, true);
    document.body.append(root);
    show(0);
  }
  function askName() {
    return new Promise((resolve) => {
      const input = h('input', { maxlength: '40', placeholder: 'O teu nome', autocomplete: 'given-name' });
      const close = modal('👋 Bem-vindo! Como te chamas?', h('form', { class: 'stack', onsubmit: async (e) => {
        e.preventDefault();
        const n = input.value.trim(); if (!n) return;
        try { await q(sb.from('members').update({ display_name: n }).eq('user_id', S.uid)); close(); await loadAll(); }
        catch (e2) { toast(e2.code === '23505' ? `Já existe alguém chamado «${n}». Usa outro nome (ex.: com o apelido).` : e2.message, 'err'); }
      } }, h('p', { class: 'muted' }, 'É assim que a outra pessoa te vê na app.'), input, h('button', { class: 'btn', type: 'submit' }, 'Guardar')),
      { onClose: resolve });
      input.focus();
    });
  }

  function render(kind = 'data') {
    if (!$('#shell')) return;
    if (!profileById(S.profileId)) S.profileId = (D().profiles[0] || {}).id || null;
    const cur = curProfile();
    document.documentElement.style.setProperty('--accent', (cur && cur.color) || '#e50914');
    renderHeader(); renderNav(); renderBanner();
    const v = getView(S.tab);
    const main = $('#view');
    if (main.firstChild !== v.root) { fill(main, v.root); kind = 'nav'; }
    if (kind === 'nav' || !v.static) v.update();
  }
  function getView(tab) {
    if (!S.views[tab]) {
      S.views[tab] = tab === 'inicio' ? homeView() : tab === 'lista' ? listView()
        : tab === 'explorar' ? exploreView() : tab === 'votacoes' ? votesView() : settingsView();
    }
    return S.views[tab];
  }
  // (cabeçalho e abas só se redesenham quando mudam mesmo — antes era a cada atualização, o que também refazia a neve da barra)
  const sameAs = (el, sig) => { if (el.dataset.sig === sig) return true; el.dataset.sig = sig; return false; };
  function renderHeader() {
    const prof = $('#profiles');
    if (!sameAs(prof, JSON.stringify([S.profileId, D().profiles.map((p) => [p.id, p.name, p.emoji, p.color, isShared(p.id)])]))) fill(prof, 
      ...D().profiles.map((p) => h('button', {
        class: `chip ${p.id === S.profileId ? 'on' : ''}`, style: { '--c': p.color },
        title: isShared(p.id) ? 'Lista partilhada' : 'Lista privada',
        onclick: () => { S.profileId = p.id; lsSet(K('profile'), p.id); render('nav'); },
      }, h('span', null, p.emoji), h('span', { translate: 'no' }, ` ${p.name}`), isShared(p.id) ? h('span', { class: 'shared' }, ' 👥') : null)),
      h('button', { class: 'chip add', title: 'Criar nova lista', onclick: () => profileDialog(null) }, '＋ Lista'));
    const net = $('#net');
    net.textContent = online() ? '🟢' : '📴';
    net.title = online() ? 'Online — sincronizado' : 'Offline';
  }
  function renderNav() {
    const nav = $('#tabs'); if (!nav) return;
    const badges = { votacoes: pendingVotesCount(), explorar: unseenNewsCount() };
    // "Votações" só aparece quando há alguma coisa para votar
    const tabs = TABS.filter(([id]) => id !== 'votacoes' || badges.votacoes || S.tab === 'votacoes');
    if (sameAs(nav, JSON.stringify([S.tab, LANG, badges, tabs.map((t) => t[0])]))) return;
    fill(nav, ...tabs.map(([id, ic, label]) => h('button', {
      class: `tab ${S.tab === id ? 'on' : ''}`, 'data-tab': id, 'aria-current': S.tab === id ? 'page' : null,
      onclick: () => go(id),
    }, h('span', { class: 'ti' }, ic), h('span', { class: 'tl' }, label),
    badges[id] ? h('span', { class: 'tb' }, badges[id] > 99 ? '99+' : badges[id]) : null)));
  }
  function renderBanner() {
    const n = queueSize();
    const b = $('#banner');
    if (!b) return;
    const inv = (S.listInvites || []).length;
    if (inv && online()) {
      fill(b, h('button', { class: 'banner invite', onclick: () => alertListInvites(true) },
        `📨 Tens ${plural(inv, 'convite', 'convites')} para ${inv === 1 ? 'uma lista partilhada' : 'listas partilhadas'} — toca para ver`));
      return;
    }
    if (!online()) fill(b, h('div', { class: 'banner off' }, `📴 Estás offline. ${n ? `${plural(n, 'alteração guardada', 'alterações guardadas')} — ` : ''}em listas partilhadas, o que fizeres agora vai a votação.`));
    else if (n) fill(b, h('div', { class: 'banner' }, `⏳ A enviar ${plural(n, 'alteração offline', 'alterações offline')}…`));
    else fill(b, );
  }

  /* --------------------------------- cartões --------------------------------- */
  function posterEl(path, title, big = false) {
    const src = imgUrl(path, big ? 'w500' : 'w342');
    if (!src) return h('div', { class: 'poster none' }, h('span', null, '🎬'), h('small', null, title || ''));
    const img = h('img', {
      class: 'poster', src, alt: '', loading: big ? 'eager' : 'lazy', decoding: 'async', width: '342', height: '513',
      srcset: big ? null : `${imgUrl(path, 'w185')} 185w, ${src} 342w`,
      sizes: big ? null : '(max-width: 420px) 46vw, 180px',
    });
    img.addEventListener('load', () => img.classList.add('loaded'), { once: true });
    img.addEventListener('error', () => img.replaceWith(h('div', { class: 'poster none' }, h('span', null, '🎬'), h('small', null, title || ''))), { once: true });
    return img;
  }
  // Só mexe no DOM se a lista de cartões mudou mesmo
  function fillGrid(grid, nodes) {
    const cur = grid.children;
    if (cur.length === nodes.length && nodes.every((n, i) => cur[i] === n)) return;
    fill(grid, ...nodes);
  }
  // Reutiliza cartões que não mudaram (não volta a desenhar nem a carregar imagens)
  const cardCache = new Map();
  function cached(key, sig, build) {
    const hit = cardCache.get(key);
    if (hit && hit.sig === sig) { cardCache.delete(key); cardCache.set(key, hit); return hit.el; }   // LRU: o mais usado fica
    const el = build();
    el.classList.add('enter');
    el.addEventListener('animationend', () => el.classList.remove('enter'), { once: true });
    cardCache.set(key, { sig, el });
    if (cardCache.size > 700) cardCache.delete(cardCache.keys().next().value);   // ~700 chega (cada um guarda o seu desenho; no iPhone a memória conta)
    return el;
  }
  function progressBar(m) {
    const p = (m.status === 'a_ver' || m.status === 'desisti') ? pctOf(m) : null;
    if (p === null) return null;
    const fillEl = h('i');
    fillEl.style.width = `${Math.max(3, p)}%`;
    return h('div', { class: `prog ${m.status === 'desisti' ? 'gave-up' : ''}`, role: 'progressbar', 'aria-valuenow': String(p), 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': `${p}%` }, fillEl);
  }
  function starsText(n) { return n ? '★'.repeat(n) + '☆'.repeat(5 - n) : ''; }
  const cardSig = (m, rs) => JSON.stringify([m.title, m.status, m.progress_s, m.ep_season, m.ep_number, m.media_type, m.pending, m.poster_path, m.vote_average, m.genres, m.added_by, m.runtime, isShared(m.profile_id), rs.map((r) => [r.user_id, r.stars]), memberName(m.added_by)]);
  function movieCard(m) {
    const rs = ratingsFor(m).filter((r) => r.stars);
    return cached(`m:${m.profile_id}:${keyOf(m)}`, cardSig(m, rs), () => buildMovieCard(m, rs));
  }
  // já existe pronto (e igual)? — para decidir se vale a pena desenhar aos bocadinhos
  const cardReady = (m) => { const hit = cardCache.get(`m:${m.profile_id}:${keyOf(m)}`); return hit && hit.sig === cardSig(m, ratingsFor(m).filter((r) => r.stars)) ? hit.el : null; };
  function buildMovieCard(m, rs) {
    const open = () => openDetails(m.tmdb_id, m, null, mtOf(m));
    return h('article', { class: `card ${m.pending ? 'pending' : ''} ${m.pending === 'remove' ? 'removing' : ''}`, tabindex: '0', onclick: open, onkeydown: (e) => { if (e.key === 'Enter') open(); } },
      h('div', { class: 'poster-wrap' }, posterEl(m.poster_path, m.title),
        m.vote_average ? h('span', { class: 'score' }, `★ ${m.vote_average}`) : null,
        m.pending === 'remove' ? null : h('button', {
          class: 'quick-act', title: tabOf(m.status) === 'visto' ? 'Voltar a «Quero ver»' : 'Marcar como visto',
          'aria-label': tabOf(m.status) === 'visto' ? 'Voltar a Quero ver' : 'Marcar como visto',
          onclick: async (e) => {
            e.stopPropagation();
            const to = tabOf(m.status) === 'visto' ? 'quero_ver' : 'visto';
            if (await setStatus(m, to)) toast(to === 'visto' ? `✅ «${m.title}» passou para Vistos` : `🍿 «${m.title}» voltou para Quero ver`);
          },
        }, tabOf(m.status) === 'visto' ? '↩' : '✓'),
        progressBar(m)),
      m.pending === 'remove' ? h('span', { class: 'badge pend' }, '⏳ remoção pendente')
        : m.status === 'a_ver' ? h('span', { class: 'badge st-a' }, `${m.pending ? '⏳ ' : ''}${mtOf(m) === 'tv' ? `📺 ${epText(m) || '…'}` : `⏸️ ${fmtTime(m.progress_s)}`}`)
          : m.status === 'desisti' ? h('span', { class: 'badge st-d' }, `${m.pending ? '⏳ ' : ''}🚫 Desisti`)
            : m.pending ? h('span', { class: 'badge pend' }, '⏳ pendente') : null,
      h('div', { class: 'card-body' },
        h('h3', { translate: 'no' }, m.title),
        h('div', { class: 'meta' }, [mtOf(m) === 'tv' ? '📺 Série' : '', year(m.release_date), mtOf(m) === 'tv' ? (m.seasons ? `${m.seasons} T` : '') : fmtRuntime(m.runtime)].filter(Boolean).join(' · ')),
        h('div', { class: 'genres' }, (m.genres || []).slice(0, 2).map((g) => h('span', { class: 'g' }, g))),
        h('div', { class: 'by' }, `${isShared(m.profile_id) ? `por ${memberName(m.added_by)}` : ''}`),
        rs.length ? h('div', { class: 'stars-mini' }, rs.map((r) => h('span', null, `${memberName(r.user_id).slice(0, 10)} ${starsText(r.stars)}`))) : null));
  }
  function tmdbCard(it, { isNew = false, ctx = '' } = {}) {
    const t = it.media_type || 'movie';
    if (t === 'person' || t === 'collection') return cached(`t:${ctx}:${t}:${it.id}`, JSON.stringify([it.title, it.poster_path]), () => buildOtherCard(it));
    const inList = S.profileId ? findInProfile(it.id, S.profileId, t) : null;
    const sig = JSON.stringify([S.profileId, inList && inList.status, isNew, it.title, it.poster_path]);
    return cached(`t:${ctx}:${t}:${it.id}`, sig, () => buildTmdbCard(it, inList, isNew, ctx));
  }
  // Pessoa (actor/realizador) ou saga — abre a página própria
  function buildOtherCard(it) {
    const person = it.media_type === 'person';
    const open = () => (person ? openPerson(it.id, it) : openCollection(it.id, it));
    return h('article', { class: `card ${person ? 'person-card' : 'saga-card'}`, tabindex: '0', onclick: open, onkeydown: (e) => { if (e.key === 'Enter') open(); } },
      h('div', { class: 'poster-wrap' }, posterEl(it.poster_path, it.title), h('span', { class: 'badge kind' }, person ? '👤' : '🎞️')),
      h('div', { class: 'card-body' },
        h('h3', { translate: 'no' }, it.title),
        h('div', { class: 'meta' }, person ? ({ Acting: 'Atores', Directing: 'Realização', Writing: 'Argumento', Production: 'Produção' }[it.department] || it.department || 'Pessoa') : 'Saga'),
        person && it.known_for && it.known_for.length ? h('div', { class: 'muted tiny', translate: 'no' }, it.known_for.join(' · ')) : null));
  }
  function buildTmdbCard(it, inList, isNew, ctx) {
    const open = () => openDetails(it.id, null, it, mtOf(it));
    // «Quero ver» / «Já vi»: o cartão muda logo ali (também nas sagas e nas páginas de pessoas, que não são redesenhadas)
    const add = (status) => async (e) => {
      e.stopPropagation();
      const card = e.currentTarget.closest('.card'), btns = [...card.querySelectorAll('.card-actions .btn, .quick-act')];
      const x = e.clientX, y = e.clientY;
      btns.forEach((b) => { b.disabled = true; });
      const ok = await addMovie(it, status);
      if (!ok) { btns.forEach((b) => { b.disabled = false; }); return; }
      let fresh = card;
      const host = card.closest('.details');
      if (card.isConnected && host && host.redraw) { host.redraw(); fresh = tmdbCard(it, { isNew, ctx }); }   // saga: também atualiza o «Juntar a saga toda (n)»
      else if (card.isConnected) { fresh = tmdbCard(it, { isNew, ctx }); if (fresh !== card) card.replaceWith(fresh); }
      const tag = fresh.querySelector('.in-list');
      if (tag) { tag.classList.remove('pop'); void tag.offsetWidth; tag.classList.add('pop'); }
      if (FEST && FEST.burst) FEST.burst(x, y);
      toast(status === 'visto' ? `✅ ${it.title} → ${L('já visto', 'watched')}` : `🍿 ${it.title} → ${curProfile().name}`);
    };
    return h('article', { class: 'card', tabindex: '0', onclick: open, onkeydown: (e) => { if (e.key === 'Enter') open(); } },
      h('div', { class: 'poster-wrap' }, posterEl(it.poster_path, it.title),
        it.vote_average ? h('span', { class: 'score' }, `★ ${it.vote_average}`) : null,
        inList ? null : h('button', { class: 'quick-act', title: 'Já vi', 'aria-label': 'Já vi', onclick: add('visto') }, '✓')),
      isNew ? h('span', { class: 'badge new' }, 'NOVO') : mtOf(it) === 'tv' ? h('span', { class: 'badge kind' }, '📺 Série') : null,
      h('div', { class: 'card-body' },
        h('h3', { translate: 'no' }, it.title),
        h('div', { class: 'meta' }, [it.role ? it.role : '', it.release_date ? (it.role ? year(it.release_date) : fmtDay(it.release_date)) : ''].filter(Boolean).join(' · ')),
        h('div', { class: 'genres' }, (it.genres || []).slice(0, 2).map((g) => h('span', { class: 'g' }, g))),
        h('div', { class: 'card-actions' }, inList
          ? h('span', { class: 'in-list' }, { visto: '✅ Já visto', a_ver: '⏸️ A meio', desisti: '🚫 Desisti' }[inList.status] || '🍿 Na lista')
          : h('button', { class: 'btn small', onclick: add('quero_ver') }, '＋ Quero ver'))));
  }

  /* -------------------------------- detalhes -------------------------------- */
  async function openDetails(tmdbId, stored, item, mt = 'movie') {
    const body = h('div', { class: 'details' });
    const dk = `${LANG}:${COUNTRY}:${mt}:${tmdbId}`;
    let full = S.details.get(dk) || (lsGet(K('details'), {})[dk]) || null;
    const draw = () => {
      const base = findInProfile(tmdbId, S.profileId, mt) || stored || item || {};
      fill(body, ...detailsContent(tmdbId, { ...base, ...(full || {}), media_type: mt, _full: !!full }, draw, () => close()));
    };
    const close = modal((stored || item || {}).title || (mt === 'tv' ? 'Série' : 'Filme'), body, { wide: true, quietTitle: true });
    draw();
    if (!S.details.has(dk) && online()) {
      try {
        full = await callFn('tmdb', { lang: LANG, region: COUNTRY, action: 'details', id: tmdbId, type: mt });
        S.details.set(dk, full);
        const dc = lsGet(K('details'), {}); dc[dk] = full;
        const ks = Object.keys(dc); if (ks.length > 150) for (const k of ks.slice(0, ks.length - 150)) delete dc[k];
        lsSet(K('details'), dc);
        if (body.isConnected) draw();
        fillMissing(tmdbId, full, mt);
      } catch (e) { if (!isNetErr(e) && body.isConnected) toast(`Detalhes: ${e.message}`, 'warn'); }
    }
  }
  async function fillMissing(tmdbId, d, mt = 'movie') {
    const m = D().movies.find((x) => x.profile_id === S.profileId && x.tmdb_id === tmdbId && mtOf(x) === mt);
    if (!m) return;
    const patch = {};
    if (!m.runtime && d.runtime) patch.runtime = d.runtime;
    if (mt === 'tv' && Number.isInteger(d.seasons) && m.seasons !== d.seasons) patch.seasons = d.seasons;
    // descrição/géneros só se guardam em português (os outros idiomas são traduzidos neste dispositivo)
    if (LANG === 'pt-PT' && !m.overview && d.overview && d.overview_lang === 'pt') patch.overview = d.overview.slice(0, 5000);
    if (LANG === 'pt-PT' && (!m.genres || !m.genres.length) && d.genres && d.genres.length) patch.genres = d.genres.slice(0, 10);
    if (Object.keys(patch).length) { try { await q(sb.from('movies').update(patch).eq('id', m.id)); } catch { /* não é grave */ } }
  }
  // Cadeias de cinema de cada país (a NOS é a maior em Portugal)
  const CHAINS = {
    PT: [['Cinemas NOS', 'https://cinemas.nos.pt'], ['UCI Cinemas', 'https://www.ucicinemas.pt'], ['Cinema City', 'https://www.cinemacity.pt']],
    BR: [['Cinemark', 'https://www.cinemark.com.br'], ['Kinoplex', 'https://www.kinoplex.com.br'], ['Cinépolis', 'https://www.cinepolis.com.br']],
    ES: [['Cinesa', 'https://www.cinesa.es'], ['Yelmo Cines', 'https://www.yelmocines.es'], ['Kinépolis', 'https://kinepolis.es']],
    FR: [['Pathé', 'https://www.pathe.fr'], ['UGC', 'https://www.ugc.fr'], ['CGR', 'https://www.cgrcinemas.fr']],
    GB: [['Odeon', 'https://www.odeon.co.uk'], ['Cineworld', 'https://www.cineworld.co.uk'], ['Vue', 'https://www.myvue.com']],
    US: [['AMC', 'https://www.amctheatres.com'], ['Regal', 'https://www.regmovies.com'], ['Cinemark', 'https://www.cinemark.com']],
    DE: [['CinemaxX', 'https://www.cinemaxx.de'], ['UCI Kinowelt', 'https://www.uci-kinowelt.de'], ['Cineplex', 'https://www.cineplex.de']],
    IT: [['The Space', 'https://www.thespacecinema.it'], ['UCI Cinemas', 'https://www.ucicinemas.it']],
  };
  function cinemaBox(d) {
    const c = d.cinema;
    if (!c || mtOf(d) === 'tv' || !/^\d{4}-\d{2}-\d{2}$/.test(c.date || '')) return null;
    const soon = c.status === 'soon';
    const q = encodeURIComponent(`${d.title} ${L('sessões cinema', 'showtimes')} ${L(CTRY.pt, CTRY.en)}`);
    return h('div', { class: `section cine ${soon ? 'soon' : 'now'}` },
      h('h3', null, soon ? `📅 ${L('Estreia nos cinemas', 'In cinemas from')} ${fmtDay(c.date)}` : `🎟️ ${L('Em exibição nos cinemas', 'Showing in cinemas')} ${countryIn()}`),
      h('p', { class: 'muted small' }, soon
        ? L(`Chega às salas ${countryIn()} — já podes ver o trailer e pô-lo na lista.`, `Coming to cinemas ${countryIn()} — watch the trailer and add it to your list.`)
        : L(`Estreou a ${fmtDay(c.date)}. Vê as sessões e compra bilhetes:`, `Released ${fmtDay(c.date)}. See showtimes and buy tickets:`)),
      h('div', { class: 'row wrap cine-links', translate: 'no' },
        (CHAINS[COUNTRY] || []).map(([name, url]) => h('a', { class: 'btn ghost small', href: url, target: '_blank', rel: 'noopener noreferrer' }, `🎬 ${name} ↗`)),
        soon ? null : h('a', { class: 'btn small', href: `https://www.google.com/search?q=${q}`, target: '_blank', rel: 'noopener noreferrer' }, L('📍 Sessões perto de mim ↗', '📍 Showtimes near me ↗'))));
  }
  // Notas: TMDB + Rotten Tomatoes (Tomatometer = críticos, Popcornmeter = público)
  function scoresRow(d) {
    const rt = d.rt || {};
    const items = [];
    if (d.vote_average) items.push(h('span', { class: 'sc', title: 'Nota média no TMDB' }, h('b', null, `★ ${d.vote_average}`), h('small', null, 'TMDB')));
    if (rt.critics) items.push(h('span', { class: `sc ${rt.critics >= 60 ? 'fresh' : 'rotten'}`, title: 'Tomatometer (críticos) — Rotten Tomatoes' },
      h('b', null, `${rt.critics >= 60 ? '🍅' : '🥀'} ${rt.critics}%`), h('small', null, 'Tomatometer')));
    if (rt.audience) items.push(h('span', { class: `sc ${rt.audience >= 60 ? 'fresh' : 'rotten'}`, title: 'Popcornmeter (público) — Rotten Tomatoes' },
      h('b', null, `🍿 ${rt.audience}%`), h('small', null, 'Popcornmeter')));
    if (!items.length) return null;
    if (rt.critics || rt.audience) items.push(rt.url
      ? h('a', { class: 'sc-src', href: rt.url, target: '_blank', rel: 'noopener noreferrer' }, 'Rotten Tomatoes ↗')
      : h('span', { class: 'sc-src' }, 'Rotten Tomatoes'));
    return h('div', { class: 'scores' }, items);
  }
  function detailsContent(tmdbId, d, redraw, close) {
    const tv = mtOf(d) === 'tv';
    const inList = S.profileId ? findInProfile(tmdbId, S.profileId, mtOf(d)) : null;
    const back = imgUrl(d.backdrop_path, 'w780');
    const parts = [];
    parts.push(h('div', { class: 'd-hero' },
      back ? h('img', { class: 'd-back', src: back, alt: '' }) : null,
      h('div', { class: 'd-top' },
        posterEl(d.poster_path, d.title, true),
        h('div', { class: 'd-info' },
          h('h2', { translate: 'no' }, d.title),
          d.original_title && d.original_title !== d.title ? h('div', { class: 'muted small' }, d.original_title) : null,
          h('div', { class: 'meta' }, (tv
            ? ['📺 Série', year(d.release_date), d.seasons ? plural(d.seasons, 'temporada', 'temporadas') : '', d.episodes ? plural(d.episodes, 'episódio', 'episódios') : '',
              d.runtime ? `${d.runtime} min/ep.` : '', d.ended === true ? 'Terminada' : d.ended === false ? 'Em exibição' : '']
            : [d.release_date ? fmtDay(d.release_date) : '', fmtRuntime(d.runtime)]).filter(Boolean).join(' · ')),
          (d.directors || []).length ? h('div', { class: 'crew-line small' }, h('span', { class: 'muted' }, tv ? L('Criação', 'Created by') : L('Realização', 'Directed by')), ' ',
            d.directors.map((p, i) => [i ? ', ' : '', h('button', { class: 'link', translate: 'no', onclick: () => openPerson(p.id, { title: p.name }) }, p.name)])) : null,
          scoresRow(d),
          d.tagline ? h('p', { class: 'tagline', translate: 'no' }, `“${d.tagline}”`) : null,
          h('div', { class: 'genres' }, (d.genres || []).map((g) => h('span', { class: 'g' }, g)))))));
    parts.push(h('p', { class: 'overview', translate: d.overview ? 'no' : null }, d.overview || (d._full || !online() ? 'Sem descrição.' : 'A carregar descrição…')));
    if (d.overview_lang && d.overview_lang !== LANG.slice(0, 2)) parts.push(h('p', { class: 'muted small' }, '(Não há descrição neste idioma — esta está noutro.)'));

    // ações
    const mv = { ...d, ...(inList || {}), runtime: (inList && inList.runtime) || d.runtime, title: d.title || (inList && inList.title) };
    const act = (label, fn, cls = 'btn ghost') => h('button', { class: cls, onclick: async () => { if (await fn()) redraw(); } }, label);
    if (!S.profileId) parts.push(h('p', { class: 'muted' }, 'Cria uma lista para guardares filmes.'));
    else if (inList) {
      const s = inList.status;
      const label = tv
        ? { quero_ver: '🍿 Quero ver', visto: '✅ Vista', a_ver: `📺 A ver — vou em ${epText(inList) || '…'}`,
          desisti: inList.ep_number ? `🚫 Desisti em ${epText(inList)}` : '🚫 Desisti' }[s] || ''
        : { quero_ver: '🍿 Quero ver', visto: '✅ Visto', a_ver: `⏸️ A meio — parei aos ${fmtTime(inList.progress_s)}`,
          desisti: inList.progress_s ? `🚫 Desisti aos ${fmtTime(inList.progress_s)}` : '🚫 Desisti' }[s] || '';
      const p = pctOf(mv.progress_s ? mv : { ...mv, progress_s: inList.progress_s });
      parts.push(h('div', { class: 'row wrap' },
        h('span', { class: 'pill' }, `${curProfile().emoji} ${curProfile().name}: `, h('span', null, label)),
        inList.pending ? h('span', { class: 'pill warn' }, '⏳ alteração offline pendente') : null));
      if (!tv && (s === 'a_ver' || s === 'desisti') && p !== null) {
        const bar = progressBar({ ...inList, runtime: mv.runtime });
        parts.push(h('div', { class: 'prog-box' }, bar,
          h('div', { class: 'muted small' }, `${fmtTime(inList.progress_s)} de ${fmtRuntime(mv.runtime)} · ${p}%${s === 'a_ver' && p < 100 ? ` · faltam ${fmtTime(mv.runtime * 60 - inList.progress_s)}` : ''}`)));
      }
      // ações: a principal em destaque, as outras em grelha certinha, «Remover» discreto (para não se carregar sem querer)
      const acts = s === 'quero_ver' ? [
          act('✅ Marcar como visto', () => setStatus(inList, 'visto'), 'btn'),
          act(tv ? '📺 Estou a ver…' : '⏸️ Parei a meio…', () => stopAt(mv, 'a_ver')),
          act('🚫 Desisti…', () => stopAt(mv, 'desisti')),
        ] : s === 'a_ver' && tv ? [
          act('⏭️ Vi o próximo episódio', () => nextEpisode(inList, mv), 'btn'),
          act('✏️ Mudar o episódio', () => stopAt(mv, 'a_ver')),
          act('✅ Acabei a série', () => setStatus(inList, 'visto')),
          act('🚫 Desisti…', () => stopAt(mv, 'desisti')),
        ] : s === 'a_ver' ? [
          act('✅ Acabei de ver', () => setStatus(inList, 'visto'), 'btn'),
          act('⏱️ Mudar o tempo', () => stopAt(mv, 'a_ver')),
          act('🚫 Desisti…', () => stopAt(mv, 'desisti')),
          act('↩️ Voltar a Quero ver', () => setStatus(inList, 'quero_ver')),
        ] : s === 'desisti' ? [
          act(tv ? '✏️ Mudar o episódio' : '⏱️ Mudar o tempo', () => stopAt(mv, 'desisti')),
          act('⏸️ Afinal vou continuar', () => stopAt(mv, 'a_ver')),
          act('↩️ Voltar a Quero ver', () => setStatus(inList, 'quero_ver')),
        ] : [
          act('↩️ Voltar a Quero ver', () => setStatus(inList, 'quero_ver')),
        ];
      parts.push(actionBlock(acts, h('button', { class: 'link danger d-del', onclick: async () => {
        if (!(await confirmBox(`Remover «${inList.title}» de «${curProfile().name}»?`, 'Remover', true))) return;
        await removeMovie(inList); close();
      } }, '🗑️ Remover da lista')));
      parts.push(ratingBox(inList));
    } else {
      parts.push(actionBlock([
        h('button', { class: 'btn', onclick: async () => { await addMovie(d.id ? d : { ...d, id: tmdbId }, 'quero_ver'); redraw(); } }, `＋ Quero ver em ${curProfile().name}`),
        h('button', { class: 'btn ghost', onclick: async () => { await addMovie(d.id ? d : { ...d, id: tmdbId }, 'visto'); redraw(); } }, '✓ Já vi'),
        act(tv ? '📺 Estou a ver…' : '⏸️ Estou a meio…', () => stopAt({ ...d, id: d.id || tmdbId }, 'a_ver', true)),
        act('🚫 Vi e desisti…', () => stopAt({ ...d, id: d.id || tmdbId }, 'desisti', true))]));
    }

    if (tv && S.profileId) {                                       // episódios: marcar vistos, onde vou e em que minuto
      const eb = episodesBox(d, tmdbId, () => findInProfile(tmdbId, S.profileId, 'tv'), redraw);
      if (eb) parts.push(eb);
    }
    if ((d.cast || []).length) parts.push(castBox(d, tv));      // quem entra (logo a seguir às ações, antes de «Onde ver»)
    // onde ver — primeiro os cinemas (quando o filme está em exibição ou a estrear no país escolhido)
    const cine = cinemaBox(d);
    if (cine) parts.push(cine);
    if (d.providers) {
      const grp = (label, list) => (list && list.length ? h('div', { class: 'prov-grp' }, h('div', { class: 'muted small' }, label),
        h('div', { class: 'prov' }, list.map((p) => h('span', { class: 'prov-item', title: p.name },
          imgUrl(p.logo, 'w92') ? h('img', { src: imgUrl(p.logo, 'w92'), alt: '' }) : null, p.name)))) : null);
      const any = ['flatrate', 'rent', 'buy'].some((k) => (d.providers[k] || []).length);
      parts.push(h('div', { class: 'section' }, h('h3', null, `📺 ${L('Onde ver', 'Where to watch')} ${countryIn()}`),
        any ? [grp('Streaming', d.providers.flatrate), grp('Alugar', d.providers.rent), grp('Comprar', d.providers.buy)] : h('p', { class: 'muted' }, L(`Ainda não está disponível em plataformas ${countryIn()}.`, `Not on streaming platforms ${countryIn()} yet.`)),
        d.providers.link ? h('a', { href: d.providers.link, target: '_blank', rel: 'noopener noreferrer' }, 'Ver todas as opções ↗') : null,
        h('div', { class: 'muted tiny' }, 'Dados de streaming: JustWatch')));
    } else if (d._full) {
      parts.push(h('div', { class: 'section' }, h('h3', null, `📺 ${L('Onde ver', 'Where to watch')} ${countryIn()}`), h('p', { class: 'muted' }, L(`Sem informação ${countryIn()}.`, `No information ${countryIn()}.`))));
    }
    const links = [];
    if (d.trailer && /^[A-Za-z0-9_-]{6,20}$/.test(d.trailer)) links.push(h('button', { class: 'btn', onclick: () => openTrailer(d.trailer, d.title) }, '▶️ Ver trailer'));
    links.push(h('a', { class: 'btn ghost', href: `https://www.themoviedb.org/${tv ? 'tv' : 'movie'}/${Number(tmdbId)}`, target: '_blank', rel: 'noopener noreferrer' }, 'TMDB ↗'));
    parts.push(h('div', { class: 'row wrap' }, links));
    return parts;
  }
  // ======================= episódios de séries =======================
  // Vistos guardados em forma compacta: «1:1-10;2:1-3,5» (temporada:episódios;…)
  function parseEps(str) {
    const map = new Map();
    if (typeof str !== 'string' || !str) return map;
    for (const part of str.split(';')) {
      const [sn, list] = part.split(':');
      const s = parseInt(sn, 10);
      if (!(s >= 0) || !list) continue;
      const set = map.get(s) || new Set();
      for (const r of list.split(',')) {
        const [a, b] = r.split('-').map((x) => parseInt(x, 10));
        if (!(a >= 1)) continue;
        const to = b >= a ? Math.min(b, a + 5000) : a;
        for (let e = a; e <= to; e++) set.add(e);
      }
      if (set.size) map.set(s, set);
    }
    return map;
  }
  function fmtEps(map) {
    const out = [];
    for (const s of [...map.keys()].sort((a, b) => a - b)) {
      const eps = [...map.get(s)].sort((a, b) => a - b);
      if (!eps.length) continue;
      const rs = [];
      let a = eps[0], p = a;
      for (const e of eps.slice(1)) { if (e === p + 1) { p = e; continue; } rs.push(a === p ? `${a}` : `${a}-${p}`); a = p = e; }
      rs.push(a === p ? `${a}` : `${a}-${p}`);
      out.push(`${s}:${rs.join(',')}`);
    }
    while (out.length && out.join(';').length > 6000) out.pop();
    return out.length ? out.join(';') : null;
  }
  const epsOp = (m, str) => ({ type: 'eps', tmdb_id: m.tmdb_id, media_type: 'tv', eps_seen: str, title: m.title });
  const countSeen = (map, seasonList) => (seasonList || []).filter((x) => x.n > 0)
    .reduce((acc, x) => acc + [...(map.get(x.n) || [])].filter((e) => e <= x.eps).length, 0);

  // nomes/durações dos episódios (guardados no dispositivo; offline mostra só os números)
  const seasonMem = new Map();
  async function seasonData(id, n) {
    const key = `${LANG}:${id}:${n}`;
    if (seasonMem.has(key)) return seasonMem.get(key);
    const all = lsGet('filmes.seasons', {});
    if (all[key] && Date.now() - all[key].t < 7 * 864e5) { seasonMem.set(key, all[key].d); return all[key].d; }
    if (!online()) return all[key] ? all[key].d : null;
    try {
      const d = await callFn('tmdb', { lang: LANG, region: COUNTRY, action: 'season', id, season: n });
      seasonMem.set(key, d);
      const keys = Object.keys(all).sort((a, b) => all[a].t - all[b].t);
      while (keys.length > 40) delete all[keys.shift()];
      all[key] = { t: Date.now(), d };
      lsSet('filmes.seasons', all);
      return d;
    } catch { return all[key] ? all[key].d : null; }
  }

  function episodesBox(d, tmdbId, getInList, redraw) {
    const seasons = (d.season_list || []).filter((x) => x.eps > 0).sort((a, b) => (a.n === 0) - (b.n === 0) || a.n - b.n);   // Especiais no fim
    const box = h('div', { class: 'section eps' });
    if (!seasons.length) {
      if (!d._full) box.append(h('h3', null, '📺 Episódios'), h('p', { class: 'muted small' }, online() ? 'A carregar episódios…' : '📴 Liga-te à internet para veres a lista de episódios.'));
      return d._full ? null : box;
    }
    const main = seasons.filter((x) => x.n > 0);
    const total = main.reduce((a, x) => a + x.eps, 0);
    let seen = parseEps((getInList() || {}).eps_seen);
    const m0 = getInList();
    const firstUnseen = () => { for (const x of main) for (let e = 1; e <= x.eps; e++) if (!(seen.get(x.n) || new Set()).has(e)) return { s: x.n, e }; return null; };
    const fu = firstUnseen();
    let cur = m0 && m0.ep_number && seasons.some((x) => x.n === (m0.ep_season || 1)) ? (m0.ep_season || 1) : fu ? fu.s : (main[0] || seasons[0]).n;
    let ask = null, saveT = 0, saving = Promise.resolve();
    const names = new Map(), showAll = new Set();

    // guarda (agrupa vários toques seguidos num só envio)
    async function flush() {
      clearTimeout(saveT); saveT = 0;
      const m = getInList();
      if (!m) return;
      const str = fmtEps(seen);
      if (str === (m.eps_seen || null)) return;
      saving = saving.then(() => doOp(m.profile_id, epsOp(m, str)));
      await saving;
    }
    const later = () => { clearTimeout(saveT); saveT = setTimeout(flush, 900); };
    async function ensureInList() {
      const m = getInList();
      if (m) return m;
      if (!S.profileId) { toast('Cria ou escolhe uma lista primeiro.', 'warn'); return null; }
      const fe = firstUnseen() || { s: cur, e: 1 };
      if (!(await addMovie({ ...d, id: tmdbId }, 'a_ver', fe))) return null;
      toast(`📺 «${d.title}» → ${curProfile().name} (${L('a ver', 'watching')})`);
      return getInList();
    }
    const setOf = (s) => { if (!seen.has(s)) seen.set(s, new Set()); return seen.get(s); };
    const epsIn = (s) => (seasons.find((x) => x.n === s) || {}).eps || 0;
    function nextAfter(s, e) {
      for (const x of main) {
        if (x.n < s) continue;
        for (let k = x.n === s ? e + 1 : 1; k <= x.eps; k++) if (!setOf(x.n).has(k)) return { s: x.n, e: k };
      }
      return null;
    }
    function askLater(text, yes) {
      ask = { text, yes };
      draw();
      const mine = ask;
      setTimeout(() => { if (ask === mine) { ask = null; draw(); } }, 9000);
    }
    async function toggle(s, e) {
      if (!(await ensureInList())) return;
      const set = setOf(s), on = !set.has(e);
      if (on) set.add(e); else set.delete(e);
      draw(); later();
      if (!on) return;
      const missing = [];
      for (let k = 1; k < e; k++) if (!set.has(k)) missing.push(k);
      if (missing.length) {
        askLater(missing.length === e - 1 ? L(`Marcar também E1–E${e - 1} como vistos?`, `Also mark E1–E${e - 1} as watched?`)
          : L(`Marcar também os ${missing.length} anteriores como vistos?`, `Also mark the ${missing.length} earlier ones as watched?`),
        () => { missing.forEach((k) => set.add(k)); draw(); later(); afterMarked(); });
      }
      await afterMarked();
    }
    // depois de marcar: se o episódio onde estavas ficou visto, passa para o seguinte por ver; se viste tudo, pergunta
    async function afterMarked() {
      const m = getInList();
      if (m && m.status === 'a_ver' && m.ep_number && setOf(m.ep_season || 1).has(m.ep_number)) {
        await flush();
        const nx = nextAfter(m.ep_season || 1, m.ep_number);
        if (nx) { if (await setStatus(m, 'a_ver', nx)) { toast(`📺 ${L('Próximo', 'Next')}: ${epText({ ep_season: nx.s, ep_number: nx.e })}`); redraw(); } }
      }
      if (countSeen(seen, seasons) >= total && total) {
        await flush();
        const mm = getInList();
        if (mm && mm.status !== 'visto' && await confirmBox(L(`🎉 Viste todos os episódios de «${d.title}»! Marcar a série como vista?`, `🎉 You watched every episode of «${d.title}»! Mark the series as watched?`), L('Marcar como vista', 'Mark as watched'))) {
          if (await setStatus(mm, 'visto')) redraw();
        }
      }
    }
    async function here(s, e) {
      const m = await ensureInList();
      if (!m) return;
      const ep = (names.get(s) || []).find((x) => x.n === e) || {};
      const isCur = (m.ep_season || 1) === s && m.ep_number === e;
      const r = await timeDialog({ title: `▶️ ${L('Vou no', "I'm on")} ${epText({ ep_season: s, ep_number: e })}`, intro: L('Em que minuto do episódio vais? (opcional)', 'What minute of the episode are you at? (optional)'),
        runtime: ep.runtime || d.runtime, initial: isCur ? m.progress_s : 0, optional: true });
      if (!r) return;
      await flush();
      if (!(await setStatus(m, 'a_ver', { s, e, t: r.s }))) return;
      toast(`▶️ ${epText({ ep_season: s, ep_number: e, progress_s: r.s })}`);
      // marcar os anteriores?
      const missing = [];
      for (const x of main) for (let k = 1; k <= x.eps && (x.n < s || (x.n === s && k < e)); k++) if (!setOf(x.n).has(k)) missing.push([x.n, k]);
      redraw();
      if (missing.length && await confirmBox(L(`Marcar como vistos os ${missing.length} episódios antes deste?`, `Mark the ${missing.length} episodes before this one as watched?`), L('Sim, marcar', 'Yes, mark them'))) {
        missing.forEach(([sn, k]) => setOf(sn).add(k));
        await flush(); redraw();
      }
    }
    function seasonAll(s, on) {
      ensureInList().then((m) => {
        if (!m) return;
        const set = setOf(s);
        for (let k = 1; k <= epsIn(s); k++) if (on) set.add(k); else set.delete(k);
        draw(); later();
        if (on) afterMarked();
      });
    }
    function loadNames(s) {
      if (names.has(s)) return;
      names.set(s, []);
      seasonData(tmdbId, s).then((sd) => { if (sd && Array.isArray(sd.episodes)) { names.set(s, sd.episodes); if (box.isConnected || !box.parentNode) draw(); } });
    }
    function draw() {
      const m = getInList();
      const seenN = countSeen(seen, seasons);
      const pct = total ? Math.round((seenN / total) * 100) : 0;
      loadNames(cur);
      const list = names.get(cur) || [];
      const today = new Date().toISOString().slice(0, 10);
      const set = setOf(cur), n = epsIn(cur);
      const rows = [];
      let from = 1, to = n;
      if (n > 30 && !showAll.has(cur)) {
        const focus = m && (m.ep_season || 1) === cur && m.ep_number ? m.ep_number : ([...Array(n)].findIndex((_, i) => !set.has(i + 1)) + 1 || 1);
        from = Math.max(1, focus - 4); to = Math.min(n, from + 24);
      }
      for (let e = from; e <= to; e++) {
        const ep = list.find((x) => x.n === e) || {};
        const isSeen = set.has(e), isCur = !!(m && m.status === 'a_ver' && (m.ep_season || 1) === cur && m.ep_number === e);
        const future = ep.air_date && ep.air_date > today;
        rows.push(h('div', { class: `ep-row ${isSeen ? 'seen' : ''} ${isCur ? 'cur' : ''} ${future ? 'future' : ''}` },
          h('button', { class: 'ep-check', 'aria-pressed': String(isSeen), 'aria-label': `E${e}: ${isSeen ? L('visto — tocar para desmarcar', 'watched — tap to unmark') : L('marcar como visto', 'mark as watched')}`, onclick: () => toggle(cur, e) }, isSeen ? '✓' : ''),
          h('button', { class: 'ep-main', onclick: () => toggle(cur, e) },
            h('span', { class: 'ep-title' }, h('b', null, `E${e}`), ep.name ? h('span', { class: 'ep-name', translate: 'no' }, ep.name) : null),
            h('span', { class: 'ep-meta' }, [ep.runtime ? `${ep.runtime} min` : '', ep.air_date ? (future ? `${L('estreia', 'airs')} ${fmtDay(ep.air_date)}` : fmtDay(ep.air_date)) : ''].filter(Boolean).join(' · '))),
          h('button', { class: `ep-here ${isCur ? 'on' : ''}`, title: L('Vou neste episódio', "I'm on this episode"), 'aria-label': L(`Vou no episódio ${e}`, `I'm on episode ${e}`), onclick: () => here(cur, e) },
            isCur ? `▶ ${m.progress_s ? fmtTime(m.progress_s) : L('aqui', 'here')}` : '▶')));
      }
      const allOn = n > 0 && [...Array(n)].every((_, i) => set.has(i + 1));
      const chips = scrollHint(h('div', { class: 'ep-seasons hscroll', role: 'tablist' }, seasons.map((x) => {
        const c = [...(seen.get(x.n) || [])].filter((e) => e <= x.eps).length;
        return h('button', { class: `gchip ${x.n === cur ? 'on' : ''} ${c >= x.eps ? 'done' : ''}`, role: 'tab', 'aria-selected': String(x.n === cur), onclick: () => { cur = x.n; ask = null; draw(); } },
          x.n === 0 ? L('Especiais', 'Specials') : `${L('T', 'S')}${x.n}`, h('small', null, c >= x.eps ? ' ✓' : ` ${c}/${x.eps}`));
      })));
      fill(box,
        h('div', { class: 'section-head' }, h('h3', null, '📺 Episódios'), h('span', { class: 'muted small' }, L(`${seenN} de ${total} vistos`, `${seenN} of ${total} watched`))),
        h('div', { class: 'ep-bar', role: 'progressbar', 'aria-valuenow': String(pct), 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('i')),
        m && m.status === 'a_ver' && m.ep_number ? h('p', { class: 'ep-now small' }, `▶️ ${L('Vais no', "You're on")} ${epText(m)}`) : h('p', { class: 'muted small ep-help' }, L('Toca num episódio para o marcar como visto · ▶ = «vou neste».', 'Tap an episode to mark it watched · ▶ = "I\'m on this one".')),
        chips,
        ask ? h('div', { class: 'ep-ask' }, h('span', null, ask.text), h('button', { class: 'btn small', onclick: () => { const a = ask; ask = null; a.yes(); } }, L('Sim', 'Yes')), h('button', { class: 'link muted', onclick: () => { ask = null; draw(); } }, L('Não', 'No'))) : null,
        h('div', { class: 'ep-list' }, rows),
        from > 1 || to < n ? h('button', { class: 'link', onclick: () => { showAll.add(cur); draw(); } }, L(`Mostrar os ${n} episódios`, `Show all ${n} episodes`)) : null,
        h('div', { class: 'row wrap ep-foot' }, h('button', { class: 'btn ghost small', onclick: () => seasonAll(cur, !allOn) },
          allOn ? L('↩️ Desmarcar esta temporada', '↩️ Unmark this season') : L('✓ Vi a temporada toda', '✓ I watched the whole season'))));
      const bar = box.querySelector('.ep-bar i');
      if (bar) bar.style.width = `${pct}%`;
    }
    draw();
    box.flush = flush;
    return box;
  }

  // Série: +1 episódio (passa para a temporada seguinte quando acaba a atual) — e marca o atual como visto
  async function nextEpisode(m, d) {
    if (m.ep_number) {
      const map = parseEps(m.eps_seen), s0 = m.ep_season || 1;
      if (!map.has(s0)) map.set(s0, new Set());
      if (!map.get(s0).has(m.ep_number)) { map.get(s0).add(m.ep_number); await doOp(m.profile_id, epsOp(m, fmtEps(map))); m = findInProfile(m.tmdb_id, m.profile_id, 'tv') || m; }
    }
    let s = m.ep_season || 1, e = (m.ep_number || 0) + 1;
    const list = (d.season_list || []).filter((x) => x.n > 0);
    const cur = list.find((x) => x.n === s);
    if (cur && e > cur.eps) {
      const nxt = list.find((x) => x.n > s);
      if (!nxt) return setStatus(m, 'visto').then((ok) => { if (ok) toast(L('🎉 Acabaste a série!', '🎉 You finished the series!')); return ok; });
      s = nxt.n; e = 1;
    }
    return setStatus(m, 'a_ver', { s, e }).then((ok) => { if (ok) toast(`📺 ${epText({ ep_season: s, ep_number: e })}`); return ok; });
  }
  // Página de uma pessoa: foto, biografia e filmes/séries
  // Elenco: quem entra e que papel faz (toca numa pessoa para ver os filmes/séries dela)
  const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  function castFace(c, size) {
    const src = imgUrl(c.profile_path, size);
    return src ? h('img', { class: 'cast-face', src, alt: '', loading: 'lazy', decoding: 'async' }) : h('span', { class: 'cast-face ph', 'aria-hidden': 'true' }, initials(c.name));
  }
  const epsEl = (c, tv) => (tv && c.eps ? h('span', { class: 'eps' }, plural(c.eps, 'episódio', 'episódios')) : null);
  function castBox(d, tv) {
    const cast = d.cast;
    const top = cast.slice(0, 15);
    const rail = scrollHint(h('div', { class: 'cast-rail hscroll', role: 'list' }, top.map((c) => h('button', {
      class: 'cast-card', role: 'listitem', title: c.character ? `${c.name} — ${c.character}` : c.name, onclick: () => openPerson(c.id, { title: c.name }),
    }, castFace(c, 'w185'), h('span', { class: 'cn', translate: 'no' }, c.name), h('span', { class: 'cr', translate: 'no' }, c.character || '—'), epsEl(c, tv)))));
    return h('div', { class: 'section cast' },
      h('div', { class: 'section-head' }, h('h3', null, '🎭 Elenco'),
        cast.length > top.length ? h('button', { class: 'link', onclick: () => openCast(d, tv) }, h('span', null, 'Ver todos'), ` (${cast.length})`) : null),
      rail);
  }
  function openCast(d, tv) {
    const list = h('div', { class: 'cast-list', role: 'list' }, d.cast.map((c) => h('button', { class: 'cast-row', role: 'listitem', onclick: () => openPerson(c.id, { title: c.name }) },
      castFace(c, 'w185'), h('span', { class: 'cast-txt' }, h('b', { translate: 'no' }, c.name), h('span', { class: 'muted small' }, h('span', { translate: 'no' }, c.character || '—'), tv && c.eps ? ' · ' : null, epsEl(c, tv))), h('span', { class: 'muted', 'aria-hidden': 'true' }, '›'))));
    modal(`🎭 ${d.title}`, h('div', { class: 'details' }, h('p', { class: 'muted small' }, 'Elenco completo — toca numa pessoa para veres onde mais entrou.'), list));
  }
  async function openPerson(id, it = {}) {
    const body = h('div', { class: 'details' }, h('div', { class: 'grid' }, ...skeletonCards(6)));
    modal(it.title || L('Pessoa', 'Person'), body, { wide: true });
    if (!online()) { fill(body, h('p', { class: 'muted' }, '📴 Precisas de internet.')); return; }
    try {
      const p = await callFn('tmdb', { lang: LANG, region: COUNTRY, action: 'person', id });
      const bits = [p.birthday ? fmtDay(p.birthday) : '', p.place || '', p.deathday ? `† ${fmtDay(p.deathday)}` : ''].filter(Boolean).join(' · ');
      const movies = (p.credits || []).filter((c) => c.media_type === 'movie'), shows = (p.credits || []).filter((c) => c.media_type === 'tv');
      fill(body,
        h('div', { class: 'd-top person-top' }, posterEl(p.poster_path, p.title, true),
          h('div', { class: 'd-info' }, h('h2', { translate: 'no' }, p.title), bits ? h('div', { class: 'muted small' }, bits) : null,
            p.biography ? h('p', { class: 'overview clamp', translate: 'no' }, p.biography) : h('p', { class: 'muted' }, 'Sem biografia.'))),
        movies.length ? rail(`🎬 ${L('Filmes', 'Movies')}`, movies.map((c) => tmdbCard(c, { ctx: `p${id}` }))) : null,
        shows.length ? rail(`📺 ${L('Séries', 'Series')}`, shows.map((c) => tmdbCard(c, { ctx: `p${id}` }))) : null,
        h('div', { class: 'row wrap' }, h('a', { class: 'btn ghost', href: `https://www.themoviedb.org/person/${Number(id)}`, target: '_blank', rel: 'noopener noreferrer' }, 'TMDB ↗')));
    } catch (e) { fill(body, h('p', { class: 'muted' }, isNetErr(e) ? '📴 Sem internet.' : e.message)); }
  }
  // Página de uma saga: todos os filmes por ordem, com botão para juntar à lista os que faltam
  async function openCollection(id, it = {}) {
    const body = h('div', { class: 'details' }, h('div', { class: 'grid' }, ...skeletonCards(6)));
    modal(it.title || 'Saga', body, { wide: true });
    if (!online()) { fill(body, h('p', { class: 'muted' }, '📴 Precisas de internet.')); return; }
    try {
      const c = await callFn('tmdb', { lang: LANG, region: COUNTRY, action: 'collection', id });
      const parts = c.parts || [];
      const draw = () => {
        const missing = S.profileId ? parts.filter((m) => !findInProfile(m.id, S.profileId, 'movie')) : [];
        fill(body,
          h('div', { class: 'd-top' }, posterEl(c.poster_path, c.title, true),
            h('div', { class: 'd-info' }, h('h2', { translate: 'no' }, c.title), h('div', { class: 'muted small' }, plural(parts.length, 'filme', 'filmes')),
              c.overview ? h('p', { class: 'overview', translate: 'no' }, c.overview) : null,
              S.profileId && missing.length ? h('button', { class: 'btn', onclick: async () => {
                for (const m of missing) await addMovie(m, 'quero_ver');
                toast(`🍿 ${plural(missing.length, 'filme', 'filmes')} → ${curProfile().name}`); draw();
              } }, `＋ ${L('Juntar a saga toda', 'Add the whole saga')} (${missing.length})`) : null)),
          h('div', { class: 'grid' }, parts.map((m, i) => { const el = tmdbCard(m, { ctx: `c${id}` }); el.dataset.n = String(i + 1); return el; })));
      };
      body.redraw = draw;
      draw();
    } catch (e) { fill(body, h('p', { class: 'muted' }, isNetErr(e) ? '📴 Sem internet.' : e.message)); }
  }
  // Trailer dentro da app (YouTube em modo de privacidade reforçada)
  function openTrailer(key, title) {
    if (!/^[A-Za-z0-9_-]{6,20}$/.test(key)) return;
    if (!online()) return toast('📴 O trailer precisa de internet.', 'warn');
    const frame = h('iframe', {
      class: 'trailer-frame', title: `Trailer — ${title || ''}`,
      src: `https://www.youtube-nocookie.com/embed/${key}?autoplay=1&rel=0&modestbranding=1&playsinline=1`,
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true,
      referrerpolicy: 'strict-origin-when-cross-origin',
      sandbox: 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox',
    });
    modal(`▶️ ${title || 'Trailer'}`, [
      h('div', { class: 'trailer-wrap' }, frame),
      h('div', { class: 'row end' }, h('a', { class: 'btn ghost small', href: `https://www.youtube.com/watch?v=${key}`, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir no YouTube ↗')),
    ], { wide: true });
  }
  function actionBlock(list, extra = null) {
    const [main, ...rest] = list;
    main.classList.add('d-main');
    rest.forEach((b, i) => { b.classList.add('d-s'); if (rest.length % 2 && i === rest.length - 1) b.classList.add('d-wide'); });
    return h('div', { class: 'd-actions' }, main, rest, extra);
  }
  function ratingBox(m) {
    const all = ratingsFor(m);
    const mine = all.find((r) => r.user_id === S.uid) || {};
    let stars = mine.stars || 0;
    const starBtns = h('div', { class: 'stars', role: 'radiogroup', 'aria-label': 'A minha avaliação' });
    // grava sozinha: ao tocar numa estrela e quando paras de escrever a nota (sem botão «Guardar»)
    const status = h('span', { class: 'save-state muted small', 'aria-live': 'polite' }, mine.pending ? '⏳ por sincronizar' : '');
    let timer = 0, saving = Promise.resolve();
    const note = h('textarea', { rows: '2', maxlength: '2000', placeholder: 'Nota pessoal (opcional) — guarda-se sozinha',
      oninput: () => { status.textContent = ''; clearTimeout(timer); timer = setTimeout(save, 1400); }, onblur: () => save() });
    note.value = mine.note || '';
    let lastSaved = JSON.stringify([stars, note.value.trim()]);
    function save() {
      clearTimeout(timer);
      const key = JSON.stringify([stars, note.value.trim()]);
      if (key === lastSaved) return saving;
      lastSaved = key;
      status.textContent = 'A guardar…'; status.className = 'save-state muted small';
      saving = saving.then(async () => {
        const r = await saveRating(m, stars, note.value.trim(), true);
        status.textContent = r === 'offline' ? '⏳ Guardado no dispositivo — sincroniza quando houver internet' : r ? '✓ Guardado' : '⚠️ Não foi possível guardar';
        status.className = `save-state small ${r === true ? 'ok' : r ? 'muted' : 'err'}`;
      });
      return saving;
    }
    const drawStars = () => fill(starBtns, ...[1, 2, 3, 4, 5].map((n) => h('button', {
      type: 'button', class: `star ${n <= stars ? 'on' : ''}`, 'aria-label': `${n} estrelas`, role: 'radio', 'aria-checked': String(n === stars),
      onclick: () => { stars = stars === n ? 0 : n; drawStars(); clearTimeout(timer); timer = setTimeout(save, 350); },
    }, '★')));
    drawStars();
    const others = all.filter((r) => r.user_id !== S.uid && (r.stars || r.note));
    return h('div', { class: 'section' },
      h('h3', null, '⭐ A minha avaliação'), starBtns, note,
      h('div', { class: 'row' }, status),
      others.length ? h('div', { class: 'others' }, others.map((r) => h('div', { class: 'other' },
        h('strong', null, memberName(r.user_id)), ' ', h('span', { class: 'gold' }, starsText(r.stars)), r.note ? h('div', { class: 'muted' }, r.note) : null))) : null);
  }
  function randomPick(list) {
    const pool = list.filter((m) => m.pending !== 'remove');
    if (!pool.length) return toast('Não há filmes para escolher.', 'warn');
    let last = null;
    const body = h('div', { class: 'random' });
    const spin = () => {
      let m; do { m = pool[Math.floor(Math.random() * pool.length)]; } while (pool.length > 1 && m === last);
      last = m;
      fill(body, 
        h('div', { class: 'random-poster' }, posterEl(m.poster_path, m.title)),
        h('h2', null, m.title),
        h('div', { class: 'meta' }, [year(m.release_date), fmtRuntime(m.runtime)].filter(Boolean).join(' · ')),
        h('div', { class: 'genres center' }, (m.genres || []).map((g) => h('span', { class: 'g' }, g))),
        h('div', { class: 'row center' },
          h('button', { class: 'btn ghost', onclick: spin }, '🎲 Outro'),
          h('button', { class: 'btn', onclick: () => { close(); openDetails(m.tmdb_id, m, null, mtOf(m)); } }, 'Ver detalhes')));
    };
    const close = modal('🎲 Hoje vamos ver…', body);
    spin();
  }

  /* ---------------------------------- vistas ---------------------------------- */
  // Fila horizontal (estilo serviços de streaming)
  function rail(title, cards, onAll, allLabel = 'Ver tudo') {
    const track = h('div', { class: 'rail-track' }, cards);
    const move = (d) => track.scrollBy({ left: d * track.clientWidth * 0.85, behavior: 'smooth' });
    return h('section', { class: 'rail' },
      h('div', { class: 'rail-head' }, h('h2', null, title),
        h('div', { class: 'row' },
          onAll ? h('button', { class: 'link small', onclick: onAll }, `${allLabel} →`) : null,
          h('button', { class: 'rail-arrow', 'aria-label': 'Anterior', onclick: () => move(-1) }, '‹'),
          h('button', { class: 'rail-arrow', 'aria-label': 'Seguinte', onclick: () => move(1) }, '›'))),
      track);
  }
  const skeletonCards = (n) => Array.from({ length: n }, () => h('div', { class: 'card skel' }, h('div', { class: 'poster' }), h('div', { class: 'card-body' }, h('i'), h('i'))));
  function notice(icon, text, action, fn) {
    return h('button', { class: 'notice', onclick: fn }, h('span', { class: 'notice-ico' }, icon), h('span', { class: 'notice-txt' }, text), h('span', { class: 'notice-go' }, `${action} →`));
  }

  /* ---------------------------------- INÍCIO ---------------------------------- */
  function homeView() {
    const root = h('section', { class: 'view home' });
    return {
      root,
      update() {
        const p = curProfile();
        const all = p ? viewMovies(p.id) : [];
        const toSee = all.filter((m) => toSeeGroup(m.status)).sort((a, b) => String(b.added_at).localeCompare(String(a.added_at)));
        const halfway = all.filter((m) => m.status === 'a_ver').sort((a, b) => (pctOf(b) || 0) - (pctOf(a) || 0));
        const seen = all.filter((m) => m.status === 'visto').sort((a, b) => String(b.watched_at || b.added_at).localeCompare(String(a.watched_at || a.added_at)));
        const hr = new Date().getHours();
        const greet = hr < 6 ? 'Boa noite' : hr < 13 ? 'Bom dia' : hr < 20 ? 'Boa tarde' : 'Boa noite';
        const first = (memberName(S.uid) || '').split(' ')[0];
        const seenIds = new Set(lsGet(K('seen'), []));
        const pend = pendingVotesCount(), inv = (S.listInvites || []).length, unseen = unseenNewsCount();
        fill(root,
          h('div', { class: 'welcome' },
            h('div', { class: 'welcome-txt' },
              h('h1', null, `${greet}${first && first !== 'Eu' ? `, ${first}` : ''} 👋`),
              h('p', null, !p ? 'Cria a tua primeira lista para começar.'
                : toSee.length ? `Há ${plural(toSee.length, 'filme', 'filmes')} por ver em ${p.emoji} ${p.name}.`
                  : `A lista ${p.emoji} ${p.name} está vazia — vamos encontrar filmes?`),
              S.festa ? festaHelloEl() : null),
            h('div', { class: 'quick' },
              toSee.length ? h('button', { class: 'btn big', onclick: () => randomPick(toSee) }, '🎲 O que vemos hoje?') : null,
              h('button', { class: `btn big ${toSee.length ? 'ghost' : ''}`, onclick: () => go('explorar') }, '🧭 Explorar filmes'))),
          pend || inv || unseen ? h('div', { class: 'notices' },
            pend ? notice('🗳️', `${plural(pend, 'alteração', 'alterações')} à espera do teu voto`, 'Votar', () => go('votacoes')) : null,
            inv ? notice('📨', `${plural(inv, 'convite', 'convites')} para uma lista partilhada`, 'Ver', () => alertListInvites(true)) : null,
            unseen ? notice('🆕', `${plural(unseen, 'filme novo', 'filmes novos')} nos cinemas e estreias`, 'Ver', () => go('explorar')) : null) : null,
          !p ? noProfileBox() : null,
          festaRail(),
          halfway.length ? rail('⏸️ Continuar a ver', halfway.slice(0, 15).map(movieCard), () => go('lista', 'quero_ver')) : null,
          toSee.length > halfway.length ? rail(`🍿 Por ver em ${p.name}`, toSee.filter((m) => m.status === 'quero_ver').slice(0, 15).map(movieCard), () => go('lista', 'quero_ver')) : null,
          S.news.now_playing.length ? rail('🎟️ Nos cinemas', S.news.now_playing.map((it) => tmdbCard(it, { isNew: !seenIds.has(it.id), ctx: 'h-np' })), () => go('explorar'))
            : online() ? rail('🎟️ Nos cinemas', skeletonCards(6)) : null,
          S.news.upcoming.length ? rail('📅 Estreias brevemente', S.news.upcoming.map((it) => tmdbCard(it, { isNew: !seenIds.has(it.id), ctx: 'h-up' })), () => go('explorar')) : null,
          seen.length ? rail('✅ Vistos recentemente', seen.slice(0, 15).map(movieCard), () => go('lista', 'visto')) : null,
          tmdbCredit());
      },
    };
  }

  function noProfileBox() {
    return h('div', { class: 'empty' }, h('p', null, 'Ainda não tens nenhuma lista.'), h('button', { class: 'btn', onclick: () => profileDialog(null) }, '＋ Criar lista'));
  }
  function listView() {
    const st = () => S.listStatus || 'quero_ver';
    let typing;
    const text = h('input', { type: 'search', placeholder: '🔎 Procurar na lista…', 'aria-label': 'Procurar na lista', oninput: () => { clearTimeout(typing); typing = setTimeout(() => v.update(), 140); } });
    const genre = h('select', { 'aria-label': 'Género', onchange: () => v.update() });
    const sort = h('select', { 'aria-label': 'Ordenar', onchange: () => v.update() },
      [['added', '🕒 Mais recentes'], ['title', '🔤 Título A-Z'], ['year', '📅 Ano'], ['score', '⭐ Nota TMDB'], ['mine', '💛 A minha nota']].map(([val, l]) => h('option', { value: val }, l)));
    const panel = h('div', { class: 'filter-panel', hidden: true }, genre, sort);
    const filtersBtn = h('button', { class: 'btn ghost', 'aria-expanded': 'false', onclick: () => {
      panel.hidden = !panel.hidden; filtersBtn.classList.toggle('on', !panel.hidden); filtersBtn.setAttribute('aria-expanded', String(!panel.hidden));
    } }, '⚙️ Filtros');
    const random = h('button', { class: 'btn', onclick: () => randomPick(filtered()) }, '🎲 Escolher');
    const seg = h('div', { class: 'seg', role: 'tablist' });
    const typeTags = scrollHint(h('div', { class: 'type-tags', role: 'group', 'aria-label': 'Tipo' }));
    const count = h('div', { class: 'muted small count' });
    const grid = h('div', { class: 'grid' });
    const toolbar = h('div', { class: 'toolbar' }, text, filtersBtn, random);
    const hero = h('div', { class: 'hero' });
    const root = h('section', { class: 'view' }, hero, h('div', { class: 'list-bar' }, seg, typeTags), toolbar, panel, count, grid);
    let heroKey = '';
    const setStatusView = (x) => { if (S.listStatus !== x) { S.listStatus = x; v.update(); } };
    function drawHero(all) {
      const p = curProfile();
      const toSee = all.filter((m) => toSeeGroup(m.status)).length;
      const seenL = all.filter((m) => m.status === 'visto');
      const nHalf = all.filter((m) => m.status === 'a_ver').length;
      const mins = seenL.filter((m) => mtOf(m) === 'movie').reduce((n, m) => n + (m.runtime || 0), 0)
        + all.filter((m) => m.status === 'a_ver' || m.status === 'desisti').reduce((n, m) => n + Math.round((m.progress_s || 0) / 60), 0);
      const withBack = all.filter((m) => m.backdrop_path);
      const key = JSON.stringify([p.id, p.name, p.emoji, toSee, nHalf, seenL.length, mins, withBack.length, isShared(p.id), profileMemberIds(p.id).length]);
      if (key === heroKey) return;
      heroKey = key;
      const pick = withBack.length ? withBack[Math.floor(Math.random() * withBack.length)] : null;
      const back = pick ? imgUrl(pick.backdrop_path, 'w1280') : null;
      const members = profileMemberIds(p.id).map(memberName);
      fill(hero,
        back ? h('img', { class: 'hero-back', src: back, alt: '', decoding: 'async' }) : null,
        h('div', { class: 'hero-in' },
          h('div', { class: 'hero-title' }, h('span', { class: 'hero-emoji' }, p.emoji), h('h1', { translate: 'no' }, p.name),
            h('button', { class: 'icon-btn hero-edit', title: 'Editar esta lista', 'aria-label': 'Editar esta lista', onclick: () => profileDialog(p) }, '✏️')),
          h('div', { class: 'hero-sub' }, isShared(p.id) ? `👥 ${members.join(' & ')}` : '🔒 Lista privada — só tu vês'),
          h('div', { class: 'stats' },
            h('div', { class: 'stat' }, h('b', null, toSee), h('span', null, 'por ver')),
            nHalf ? h('div', { class: 'stat' }, h('b', null, nHalf), h('span', null, 'a meio')) : null,
            h('div', { class: 'stat' }, h('b', null, seenL.length), h('span', null, plural(seenL.length, 'visto', 'vistos').replace(/^\d+ /, ''))),
            mins ? h('div', { class: 'stat' }, h('b', null, `${Math.round(mins / 60)}h`), h('span', null, 'vistas')) : null)));
    }
    function filtered() {
      if (!S.profileId) return [];
      const t = text.value.trim().toLowerCase();
      const g = genre.value;
      const status = st();
      const lt = S.listType || 'all';
      const list = viewMovies(S.profileId).filter((m) => tabOf(m.status) === status && (lt === 'all' || mtOf(m) === lt)
        && (!t || `${m.title} ${m.original_title || ''}`.toLowerCase().includes(t))
        && (!g || (m.genres || []).includes(g)));
      const myStars = (m) => (ratingsFor(m).find((r) => r.user_id === S.uid) || {}).stars || 0;
      const by = {
        added: (a, b) => String(status === 'visto' ? b.watched_at || b.added_at : b.added_at).localeCompare(String(status === 'visto' ? a.watched_at || a.added_at : a.added_at)),
        title: (a, b) => a.title.localeCompare(b.title, 'pt'),
        year: (a, b) => String(b.release_date || '').localeCompare(String(a.release_date || '')),
        score: (a, b) => (b.vote_average || 0) - (a.vote_average || 0),
        mine: (a, b) => myStars(b) - myStars(a),
      }[sort.value];
      list.sort(by);
      // os que estão a meio aparecem primeiro em «Quero ver»
      if (status === 'quero_ver' && sort.value === 'added') list.sort((a, b) => (b.status === 'a_ver') - (a.status === 'a_ver'));
      return list;
    }
    const v = {
      root,
      update() {
        if (!S.profileId) { toolbar.hidden = true; hero.hidden = true; seg.hidden = true; panel.hidden = true; count.textContent = ''; fill(grid, noProfileBox()); return; }
        toolbar.hidden = false; hero.hidden = false; seg.hidden = false;
        const status = st();
        const everything = viewMovies(S.profileId);
        drawHero(everything);
        const nTo = everything.filter((m) => tabOf(m.status) === 'quero_ver').length;
        const nSeen = everything.filter((m) => tabOf(m.status) === 'visto').length;
        fill(seg,
          h('button', { class: status === 'quero_ver' ? 'on' : '', role: 'tab', 'aria-selected': String(status === 'quero_ver'), onclick: () => setStatusView('quero_ver') }, '🍿 Quero ver', h('span', { class: 'seg-n' }, nTo)),
          h('button', { class: status === 'visto' ? 'on' : '', role: 'tab', 'aria-selected': String(status === 'visto'), onclick: () => setStatusView('visto') }, '✅ Vistos', h('span', { class: 'seg-n' }, nSeen)));
        random.hidden = status !== 'quero_ver';
        // etiquetas de tipo (com quantos há de cada)
        const inTab = everything.filter((m) => tabOf(m.status) === status);
        const nMov = inTab.filter((m) => mtOf(m) === 'movie').length, nTv = inTab.length - nMov;
        if (!['all', 'movie', 'tv'].includes(S.listType)) S.listType = 'all';
        const tag = (id, label, n) => h('button', { class: `gchip ${S.listType === id ? 'on' : ''}`, 'aria-pressed': String(S.listType === id),
          onclick: () => { S.listType = id; v.update(); } }, label, h('span', { class: 'seg-n' }, n));
        fill(typeTags, tag('all', '✨ Tudo', inTab.length), tag('movie', '🎬 Filmes', nMov), tag('tv', '📺 Séries', nTv));
        const all = everything.filter((m) => tabOf(m.status) === status && ((S.listType || 'all') === 'all' || mtOf(m) === S.listType));
        const gs = [...new Set(all.flatMap((m) => m.genres || []))].sort((a, b) => a.localeCompare(b, 'pt'));
        const sel = genre.value;
        fill(genre, h('option', { value: '' }, '🎭 Todos os géneros'), ...gs.map((g) => h('option', { value: g }, g)));
        genre.value = gs.includes(sel) ? sel : '';
        const active = !!(genre.value || sort.value !== 'added');
        filtersBtn.textContent = active ? '⚙️ Filtros •' : '⚙️ Filtros';
        const list = filtered();
        const lt = S.listType || 'all';
        count.textContent = list.length ? (lt === 'tv' ? plural(list.length, 'série', 'séries') : lt === 'movie' ? plural(list.length, 'filme', 'filmes') : plural(list.length, 'título', 'títulos')) : '';
        // listas grandes: desenha logo os primeiros e o resto aos bocadinhos (o ecrã aparece na hora, mesmo no telemóvel)
        const FIRST = 36;
        const tok = (grid.drawTok = (grid.drawTok || 0) + 1);
        const ready = list.map(cardReady);
        if (list.length > FIRST + 24) {
          const kids = grid.children;
          if (kids.length === list.length && ready.every((n, i) => n && kids[i] === n)) return;   // nada mudou
          const firstCards = list.slice(0, FIRST).map((m, i) => ready[i] || movieCard(m));
          {
            fill(grid, ...firstCards);
            let i = FIRST;
            const more = () => {
              if (grid.drawTok !== tok || !grid.isConnected) return;   // entretanto mudou (outra aba/filtro) ou saíste: pára
              const end = Math.min(list.length, i + 48);
              const chunk = [];
              for (; i < end; i++) chunk.push(ready[i] || movieCard(list[i]));
              grid.append(...chunk);
              if (i < list.length) requestAnimationFrame(more);
            };
            requestAnimationFrame(more);
          }
          return;
        }
        fillGrid(grid, (list.length ? list.map((m, i) => ready[i] || movieCard(m)) : [h('div', { class: 'empty' },
          all.length ? [h('div', { class: 'empty-ico' }, '🔎'), h('p', null, 'Nenhum filme com estes filtros.')]
            : status === 'quero_ver'
              ? [h('div', { class: 'empty-ico' }, '🍿'), h('h3', null, 'A lista está vazia'), h('p', null, 'Adiciona filmes a partir das estreias ou da pesquisa.'),
                 h('div', { class: 'row center wrap' }, h('button', { class: 'btn', onclick: () => go('explorar') }, '🧭 Explorar filmes'))]
              : [h('div', { class: 'empty-ico' }, '🎞️'), h('h3', null, 'Ainda nada visto'), h('p', null, 'Toca no ✓ de um poster para o marcar como visto.')])]));
      },
    };
    return v;
  }
  // Listas extra do Explorar (séries e pessoas), guardadas no dispositivo por idioma/país
  async function loadExtra(kind, force) {
    const key = K('extra');
    const all = lsGet(key, {});
    const c = all[kind];
    if (!force && c && c.lang === LANG && c.region === COUNTRY && Date.now() - c.at < 6 * 3600e3) return c;
    if (!online()) return c || null;
    const jobs = kind === 'tv'
      ? { on_the_air: { type: 'tv', kind: 'on_the_air' }, popular: { type: 'tv', kind: 'popular' }, top_rated: { type: 'tv', kind: 'top_rated' } }
      : { people: { kind: 'people' } };
    const out = { lang: LANG, region: COUNTRY, at: Date.now() };
    await Promise.all(Object.entries(jobs).map(async ([k, p]) => {
      try { out[k] = (await callFn('tmdb', { lang: LANG, region: COUNTRY, action: 'list', ...p })).results || []; } catch { out[k] = (c && c[k]) || []; }
    }));
    all[kind] = out; lsSet(key, all);
    return out;
  }
  // linhas de etiquetas que deslizam para o lado: esbatido onde há mais e roda do rato a deslizar (janelas estreitas)
  function scrollHint(el) {
    let pend = 0;
    const upd = () => { if (!pend) pend = requestAnimationFrame(updNow); };
    const updNow = () => {
      pend = 0;
      const max = el.scrollWidth - el.clientWidth;
      el.classList.toggle('more-r', max > 4 && el.scrollLeft < max - 4);
      el.classList.toggle('more-l', max > 4 && el.scrollLeft > 4);
    };
    el.classList.add('hscroll');
    el.addEventListener('scroll', upd, { passive: true });
    el.addEventListener('wheel', (e) => {
      if (el.scrollWidth <= el.clientWidth + 2 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const max = el.scrollWidth - el.clientWidth;
      if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max)) return;   // no fim, deixa a página andar
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    }, { passive: false });
    new ResizeObserver(upd).observe(el);
    new MutationObserver(upd).observe(el, { childList: true });
    return el;
  }
  function exploreView() {
    const KINDS = [['multi', '✨ Tudo'], ['movie', '🎬 Filmes'], ['tv', '📺 Séries'], ['person', '👤 Pessoas'], ['collection', '🎞️ Sagas']];
    const HINT = { multi: '🔍 Procura um filme, série ou pessoa…', movie: '🔍 Procura um filme…', tv: '🔍 Procura uma série…', person: '🔍 Procura uma pessoa (ex.: Tom Hanks)…', collection: '🔍 Procura uma saga (ex.: Harry Potter)…' };
    let timer, items = [], runId = 0, mode = 'browse';
    let kind = ['multi', 'movie', 'tv', 'person', 'collection'].includes(S.exploreKind) ? S.exploreKind : 'multi';
    // filmes da época: a festa de agora (ou a que escolheste na Conta / em «Ver mais» no Início); combina com os géneros
    let fest = S.exploreFesta || null;
    let page = 1, pages = 1;
    const festNow = () => (S.festa && S.festa.movies ? S.festa : null);
    const genreCache = {};
    const gKind = () => (kind === 'tv' ? 'tv' : 'movie');                  // em «Tudo», os géneros são os dos filmes
    const genresOf = (k) => genreCache[k] || (genreCache[k] = lsGet(`filmes.genres2.${LANG}.${k}`, null));
    const input = h('input', { type: 'search', class: 'big-search', placeholder: HINT[kind], 'aria-label': 'Procurar',
      oninput: () => { clearTimeout(timer); timer = setTimeout(run, 450); },
      onkeydown: (ev) => { if (ev.key === 'Enter') { clearTimeout(timer); run(); } } });
    const genre = h('select', { 'aria-label': 'Género', hidden: true, onchange: () => run() });   // o género escolhe-se pelos botões
    const sort = h('select', { 'aria-label': 'Ordenar', onchange: () => run() },
      [['popular', '🔥 Populares'], ['rating', '⭐ Mais bem avaliados'], ['recent', '🆕 Mais recentes']].map(([v2, l]) => h('option', { value: v2 }, l)));
    const kinds = scrollHint(h('div', { class: 'type-tags kinds', role: 'tablist', 'aria-label': 'Tipo' }));
    const chips = scrollHint(h('div', { class: 'genre-chips' }));
    const msg = h('p', { class: 'muted small' });
    const results = h('div', { class: 'grid' });
    const browse = h('div', { class: 'browse' });
    const clear = h('button', { class: 'link small', hidden: true, onclick: () => { input.value = ''; genre.value = ''; if (fest) { fest = null; S.exploreFesta = null; drawKinds(); } run(); } }, '✕ Limpar');
    // «Mostrar mais» no fim dos resultados (géneros e filmes da época)
    const more = h('div', { class: 'row center more-row', hidden: true }, h('button', { class: 'btn ghost', onclick: () => run(true) }, L('⬇️ Mostrar mais', '⬇️ Show more')));
    const setFest = (f) => { fest = f; S.exploreFesta = f; if (f) { kind = 'movie'; S.exploreKind = 'movie'; input.value = ''; } drawKinds(); loadGenres(); run(); };
    const drawKinds = () => {
      const fc = fest || festNow();
      fill(kinds, fc ? h('button', { class: `gchip festa-pick ${fest ? 'on' : ''}`, 'aria-pressed': String(!!fest), translate: 'no',
        title: L('Filmes para a época', 'Movies for the season'), onclick: () => setFest(fest ? null : fc) }, festaMoviesLabel(fc)) : null,
      KINDS.map(([k, label]) => h('button', { class: `gchip ${kind === k && !fest ? 'on' : ''}`, role: 'tab', 'aria-selected': String(kind === k && !fest),
        onclick: () => { if (kind === k && !fest) return; fest = null; S.exploreFesta = null; kind = k; S.exploreKind = k; genre.value = ''; input.placeholder = HINT[k]; drawKinds(); loadGenres(); run(); } }, label)));
    };
    const drawGenres = () => {
      const show = kind === 'multi' || kind === 'movie' || kind === 'tv';
      chips.hidden = !show;
      const list = (show && genresOf(gKind())) || [];
      const sel = genre.value;
      fill(genre, h('option', { value: '' }, '🎭 Todos os géneros'), list.map((g) => h('option', { value: String(g.id) }, g.name)));
      genre.value = list.some((g) => String(g.id) === sel) ? sel : '';
      fill(chips, list.map((g) => h('button', { class: `gchip ${genre.value === String(g.id) ? 'on' : ''}`,
        onclick: () => {
          genre.value = genre.value === String(g.id) ? '' : String(g.id);
          if (kind === 'multi' && genre.value) { kind = 'movie'; S.exploreKind = kind; drawKinds(); }   // género escolhido em «Tudo» → filmes
          run();
        } }, g.name)));
    };
    async function loadGenres() {
      const k = gKind();
      if (genresOf(k) || !online()) { drawGenres(); return; }
      try {
        genreCache[k] = (await callFn('tmdb', { lang: LANG, region: COUNTRY, action: 'genres', type: k })).genres || [];
        lsSet(`filmes.genres2.${LANG}.${k}`, genreCache[k]);
      } catch { /* sem géneros por agora */ }
      drawGenres();
    }
    const offline = () => h('div', { class: 'empty' }, '📴 Sem internet — as novidades aparecem quando estiveres online.');
    function drawBrowse() {
      const seen = new Set(lsGet(K('seen'), []));
      const n = S.news;
      const movieRails = () => [
        n.now_playing.length ? rail(`🎟️ ${L('Nos cinemas', 'In cinemas')} ${countryIn()}`, n.now_playing.map((it) => tmdbCard(it, { isNew: !seen.has(it.id), ctx: 'np' })))
          : online() ? rail(`🎟️ ${L('Nos cinemas', 'In cinemas')} ${countryIn()}`, skeletonCards(6)) : offline(),
        n.upcoming.length ? rail('📅 Estreias brevemente', n.upcoming.map((it) => tmdbCard(it, { isNew: !seen.has(it.id), ctx: 'up' }))) : null,
        (n.popular || []).length ? rail('🔥 Populares agora', n.popular.map((it) => tmdbCard(it, { ctx: 'pop' }))) : null];
      const tvX = lsGet(K('extra'), {}).tv, ppl = lsGet(K('extra'), {}).person;
      const okX = (x) => x && x.lang === LANG && x.region === COUNTRY;
      const tvRail = (k, title) => (okX(tvX) && (tvX[k] || []).length ? rail(title, tvX[k].map((it) => tmdbCard(it, { ctx: `tv-${k}` })))
        : online() ? rail(title, skeletonCards(6)) : null);
      let parts;
      if (kind === 'movie') parts = movieRails();
      else if (kind === 'tv') parts = [tvRail('on_the_air', '📺 Séries no ar esta semana'), tvRail('popular', '🔥 Séries populares'), tvRail('top_rated', '⭐ Séries mais bem avaliadas')];
      else if (kind === 'person') parts = [okX(ppl) && (ppl.people || []).length ? rail('👤 Pessoas populares', ppl.people.map((it) => tmdbCard(it, { ctx: 'ppl' })))
        : online() ? rail('👤 Pessoas populares', skeletonCards(6)) : offline()];
      else if (kind === 'collection') {
        parts = [h('div', { class: 'empty saga-hint' }, h('div', { class: 'empty-ico' }, '🎞️'),
          h('p', null, 'Uma saga junta todos os filmes de uma série de filmes, por ordem. Experimenta:'),
          h('div', { class: 'row center wrap' }, ['Harry Potter', 'Star Wars', 'The Lord of the Rings', 'Toy Story', 'Mission: Impossible', 'Jurassic Park'].map((q2) =>
            h('button', { class: 'gchip', translate: 'no', onclick: () => { input.value = q2; run(); } }, q2))))];
      } else parts = [...movieRails().slice(0, 2), tvRail('popular', '📺 Séries populares'), (n.popular || []).length ? rail('🔥 Filmes populares', n.popular.map((it) => tmdbCard(it, { ctx: 'pop' }))) : null];
      fill(browse, ...parts,
        kind === 'collection' ? null : h('div', { class: 'row' }, h('button', { class: 'btn ghost small', disabled: !online(),
          onclick: () => { if (kind === 'tv' || kind === 'multi') loadExtra('tv', true).then(() => mode === 'browse' && drawBrowse()); if (kind === 'person') loadExtra('person', true).then(() => mode === 'browse' && drawBrowse()); if (kind !== 'tv' && kind !== 'person') loadNews(true); } }, '🔄 Atualizar'),
        h('span', { class: 'muted tiny' }, n.at ? `Atualizado ${fmtDate(n.at)}` : '')));
      if (S.tab === 'explorar') markNewsSeenSoon();
      // carrega o que faltar (séries/pessoas) e volta a desenhar
      const need = (kind === 'tv' || kind === 'multi') && !okX(tvX) ? 'tv' : kind === 'person' && !okX(ppl) ? 'person' : null;
      if (need && online() && !S.extraLoading) { S.extraLoading = true; loadExtra(need).finally(() => { S.extraLoading = false; if (mode === 'browse' && root.isConnected) drawBrowse(); }); }
    }
    async function run(next = false) {
      drawGenres();
      const qv = input.value.trim();
      if (qv.length >= 2 && fest) { fest = null; S.exploreFesta = null; drawKinds(); }   // a escrever → pesquisa normal
      const gId = genre.value;
      const gName = gId && genresOf(gKind()) ? (genresOf(gKind()).find((g) => String(g.id) === gId) || {}).name : '';
      mode = qv.length >= 2 || gId || fest ? 'results' : 'browse';
      clear.hidden = mode === 'browse';
      sort.hidden = !((gId || fest) && qv.length < 2);
      browse.hidden = mode !== 'browse'; results.hidden = mode === 'browse';
      if (!next) { page = 1; pages = 1; more.hidden = true; }
      if (mode === 'browse') { msg.textContent = ''; drawBrowse(); return; }
      if (!online()) { msg.textContent = '📴 A pesquisa precisa de internet.'; return; }
      const my = ++runId;
      if (next) { page++; more.firstChild.disabled = true; } else { msg.textContent = 'A procurar…'; fill(results, ...skeletonCards(6)); }
      try {
        let r;
        if (qv.length >= 2) {
          r = await callFn('tmdb', { lang: LANG, region: COUNTRY, action: 'search', query: qv, type: kind });
          if (gName) r.results = (r.results || []).filter((m) => (m.genres || []).includes(gName));
        } else if (fest) {
          r = await callFn('tmdb', { lang: LANG, region: COUNTRY, action: 'festa', ...fest.movies, filter: Number(gId) || undefined, sort: sort.value, page });
        } else {
          r = await callFn('tmdb', { lang: LANG, region: COUNTRY, action: 'discover', genre: Number(gId), sort: sort.value, type: gKind(), page });
        }
        if (my !== runId) return;
        const got = r.results || [];
        if (next) { const have = new Set(items.map((x) => `${mtOf(x)}:${x.id}`)); items = items.concat(got.filter((x) => !have.has(`${mtOf(x)}:${x.id}`))); } else items = got;
        pages = r.pages || 1;
        more.hidden = !(qv.length < 2 && page < pages && got.length);
        more.firstChild.disabled = false;
        if (r.fuzzy && items.length) { msg.textContent = `🤔 Não encontrei «${qv}». Querias dizer…?`; v.update(); return; }
        const sortTxt = sort.options[sort.selectedIndex].text;
        msg.textContent = items.length
          ? (qv.length >= 2 ? `${plural(items.length, 'resultado', 'resultados')}${gName ? ` em ${gName}` : ''}`
            : fest ? `${festaMoviesLabel(fest)}${gName ? ` · 🎭 ${gName}` : ''} · ${sortTxt}` : `🎭 ${gName} · ${sortTxt}`)
          : fest ? (gName ? L(`Não há filmes desta época em «${gName}». Experimenta outro género.`, `No movies for this season in "${gName}". Try another genre.`) : L('Não encontrei filmes para esta época.', "I couldn't find movies for this season."))
            : (gName ? `Nada encontrado em «${gName}». Tenta outro género ou tira o filtro.` : 'Não encontrei nada nem nenhum título parecido. Confirma o nome.');
        v.update();
      } catch (err) { if (next) { page--; more.firstChild.disabled = false; } if (my === runId) msg.textContent = isNetErr(err) ? '📴 Sem internet.' : err.message; }
    }
    const root = h('section', { class: 'view' },
      h('div', { class: 'search-head' }, h('div', { class: 'search-box' }, input, h('kbd', { title: 'Atalho: tecla /', 'aria-hidden': 'true' }, '/')), kinds),
      chips, h('div', { class: 'toolbar' }, genre, sort, clear, msg), results, more, browse, tmdbCredit());
    const v = {
      root,
      update() {
        // vieste do «Ver mais» do Início ou da lista de festas na Conta → mostra os filmes dessa festa
        if (S.exploreFesta && S.exploreFesta !== fest) { fest = S.exploreFesta; genre.value = ''; input.value = ''; kind = 'movie'; drawKinds(); loadGenres(); run(); return; }
        if (fest && mode === 'browse') { run(); return; }
        if (mode === 'browse') drawBrowse();
        else fillGrid(results, items.map((it) => tmdbCard(it, { ctx: 'search' })));
      },
    };
    results.hidden = true;
    drawKinds();
    setTimeout(() => { loadGenres().then(() => { drawGenres(); if (mode === 'browse') drawBrowse(); }); }, 30);
    return v;
  }
  function votesView() {
    const root = h('section', { class: 'view' });
    return {
      root,
      update() {
        const pending = D().proposals.filter((p) => p.status === 'pending');
        const resolved = D().proposals.filter((p) => p.status !== 'pending').slice(0, 40);
        const batches = new Map();
        for (const p of [...pending].sort((a, b) => a.op_index - b.op_index)) {
          if (!batches.has(p.batch_id)) batches.set(p.batch_id, []);
          batches.get(p.batch_id).push(p);
        }
        fill(root, 
          h('div', { class: 'intro' }, h('h2', null, '🗳️ Votações'),
            h('p', { class: 'muted' }, 'Aqui aparecem as alterações feitas sem internet em listas partilhadas. Cada uma só é aplicada quando todos os membros da lista aprovam ✅. Basta um ❌ para ser rejeitada.')),
          !online() ? h('div', { class: 'banner off' }, '📴 Precisas de internet para votar.') : null,
          batches.size ? [...batches.values()].map(batchCard) : h('div', { class: 'empty' }, '✨ Nada para votar.'),
          resolved.length ? h('details', { class: 'history' }, h('summary', null, `Histórico (${resolved.length})`),
            resolved.map((p) => h('div', { class: `hist ${p.status}` }, p.status === 'approved' ? '✅ ' : '❌ ', p.summary,
              h('span', { class: 'muted small' }, ` · ${memberName(p.author_id)} · ${(profileById(p.profile_id) || {}).name || ''} · ${fmtDate(p.resolved_at)}`)))) : null);
      },
    };
  }
  function batchCard(list) {
    const p0 = list[0];
    const prof = profileById(p0.profile_id);
    const memberIds = profileMemberIds(p0.profile_id);
    const myVote = (p) => D().votes.find((v) => v.proposal_id === p.id && v.user_id === S.uid);
    return h('div', { class: 'batch', style: { '--c': (prof && prof.color) || '#e50914' } },
      h('div', { class: 'batch-head' },
        h('strong', null, `${p0.author_id === S.uid ? 'Tu fizeste' : `${memberName(p0.author_id)} fez`} ${plural(list.length, 'alteração', 'alterações')} offline`),
        h('div', { class: 'muted small' }, `${prof ? `${prof.emoji} ${prof.name}` : ''} · feito ${fmtDate(p0.made_at)}`)),
      list.map((p) => {
        const mv = myVote(p);
        return h('div', { class: 'prop' },
          h('div', { class: 'prop-text' }, p.summary),
          h('div', { class: 'voters' }, memberIds.map((uid) => {
            const vt = D().votes.find((v) => v.proposal_id === p.id && v.user_id === uid);
            return h('span', { class: `voter ${vt ? (vt.approve ? 'yes' : 'no') : 'wait'}` }, `${vt ? (vt.approve ? '✅' : '❌') : '⏳'} ${memberName(uid)}`);
          })),
          h('div', { class: 'prop-actions' },
            h('button', { class: `btn small ${mv && mv.approve ? '' : 'ghost'}`, disabled: !online(), onclick: () => vote([p], true) }, '✅ Aprovar'),
            h('button', { class: `btn small danger ${mv && !mv.approve ? '' : 'ghost'}`, disabled: !online(), onclick: () => vote([p], false) }, '❌ Rejeitar')));
      }),
      list.length > 1 ? h('div', { class: 'row end' },
        h('button', { class: 'btn', disabled: !online(), onclick: () => vote(list, true) }, '✅ Aprovar todas'),
        h('button', { class: 'btn danger', disabled: !online(), onclick: () => vote(list, false) }, '❌ Rejeitar todas')) : null);
  }
  async function vote(list, approve) {
    if (!online()) return toast('Precisas de internet para votar.', 'warn');
    let applied = 0, rejected = 0, waiting = 0;
    try {
      for (const p of list) {
        const r = await rpc('vote_proposal', { p_id: p.id, p_approve: approve });
        if (r === 'approved') applied++; else if (r === 'rejected') rejected++; else waiting++;
      }
    } catch (e) { toast(e.message, 'err'); }
    await loadAll().catch(() => {});
    if (applied) toast(`✅ ${plural(applied, 'alteração aprovada por todos e aplicada', 'alterações aprovadas por todos e aplicadas')}`);
    if (rejected) toast(`❌ ${plural(rejected, 'alteração rejeitada', 'alterações rejeitadas')}`, 'warn');
    if (waiting) toast('🗳️ Voto registado — falta o voto da outra pessoa');
  }

  /* -------------------------------- definições -------------------------------- */
  function settingsView() {
    const root = h('section', { class: 'view settings' });
    return {
      root, static: true,
      update() {
        const me = D().members.find((m) => m.user_id === S.uid) || {};
        const name = h('input', { maxlength: '40', value: me.display_name || '' });
        const sec = (id, title, ...kids) => h('div', { class: 'set-sec', id: `sec-${id}` }, h('h2', { class: 'set-title' }, title), ...kids);
        const jump = (id, label) => h('button', { class: 'gchip', onclick: () => { const el = document.getElementById(`sec-${id}`); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, label);
        const initial = ((me.display_name || S.username || '?').trim()[0] || '?').toUpperCase();
        fill(root,
          h('div', { class: 'set-head' },
            h('div', { class: 'avatar' }, initial),
            h('div', null, h('div', { class: 'set-name' }, me.display_name || 'Sem nome', S.isAdmin ? h('span', { class: 'tag' }, 'admin') : null),
              h('div', { class: 'muted small' }, `@${S.username || accountLabel(S.email)}`))),
          scrollHint(h('div', { class: 'genre-chips jump' }, jump('perfil', '👤 Perfil'), jump('seguranca', '🛡️ Segurança'), S.isAdmin ? jump('admin', '👑 Administração') : null, jump('app', '📱 App'))),
          sec('perfil', '👤 Perfil',
          card('✏️ O meu nome', h('form', { class: 'row', onsubmit: async (e) => {
            e.preventDefault(); const n = name.value.trim(); if (!n) return;
            try { await q(sb.from('members').update({ display_name: n }).eq('user_id', S.uid)); await loadAll(); toast('Nome guardado'); }
            catch (e2) { toast(isNetErr(e2) ? 'Precisas de internet.' : e2.code === '23505' ? `Já existe alguém chamado «${n}». Usa outro nome.` : e2.message, 'err'); }
          } }, name, h('button', { class: 'btn', type: 'submit' }, 'Guardar')), h('p', { class: 'muted small' }, `Nome de utilizador: @${S.username || accountLabel(S.email)} — é com ele que os outros te encontram para partilhar listas.`))),
          sec('seguranca', '🛡️ Segurança',
            card('📱 Dispositivos com acesso', devicesBox()),
            card('🔐 Verificação em 2 passos', securityBox()),
            card('🔑 Mudar password', passwordForm()),
            card('📜 Atividade de segurança', activityBox())),
          S.isAdmin ? sec('admin', '👑 Administração', card('🎟️ Convites e pessoas', adminBox())) : null,
          sec('app', '📱 App',
            card('🌐 Idioma / Language', langBox()),
            card(L('🌍 País', '🌍 Country'), countryBox()),
            card(L('🎉 Temas festivos', '🎉 Festive themes'), festasBox()),
            card('🎓 Tutorial', h('p', { class: 'muted small' }, 'Um passeio rápido pelas coisas mais importantes da app.'),
              h('button', { class: 'btn ghost', onclick: () => { go('inicio'); setTimeout(() => startTour({ manual: true }), 250); } }, '▶️ Ver tutorial')),
            card('🔄 Sincronização', syncBox()),
            card('🗳️ Votações', h('p', { class: 'muted small' }, 'Alterações feitas sem internet em listas partilhadas.'), h('button', { class: 'btn ghost', onclick: () => go('votacoes') }, 'Ver votações e histórico')),
            card('ℹ️ Sobre e aviso legal', aboutBox())),
          h('button', { class: 'btn danger full', onclick: logout }, '🚪 Terminar sessão neste dispositivo'));
      },
    };
  }
  const card = (title, ...kids) => h('div', { class: 'set-card' }, h('h3', null, title), ...kids);
  function setLang(l) {
    if (l === LANG) return;
    lsSet('filmes.lang', l);
    location.reload();
  }
  function langBox() {
    return h('div', { class: 'stack', translate: 'no' },
      h('p', { class: 'muted small' }, LANG === 'en-US' ? 'App language, movie titles, descriptions and genres.' : 'Idioma da app e dos títulos, descrições e géneros dos filmes.'),
      h('div', { class: 'seg' },
        h('button', { class: LANG === 'pt-PT' ? 'on' : '', onclick: () => setLang('pt-PT') }, '🇵🇹 Português'),
        h('button', { class: LANG === 'en-US' ? 'on' : '', onclick: () => setLang('en-US') }, '🇬🇧 English')),
      h('p', { class: 'muted tiny' }, LANG === 'en-US' ? 'Search works in any language (e.g. "O Padrinho" or "The Godfather").' : 'A pesquisa funciona em qualquer língua (ex.: «O Padrinho» ou «The Godfather»).'));
  }
  function tmdbCredit() {
    return h('p', { class: 'credit' }, 'Dados e imagens de filmes: ', h('a', { href: 'https://www.themoviedb.org', target: '_blank', rel: 'noopener noreferrer' }, 'TMDB'),
      '. This product uses the TMDB API but is not endorsed or certified by TMDB.');
  }
  // Créditos e aviso legal (exigidos pelos termos da TMDB e da JustWatch)
  function aboutBox() {
    const logo = h('img', { class: 'tmdb-logo', src: 'icons/tmdb-logo.svg', alt: 'The Movie Database (TMDB)' });
    logo.addEventListener('error', () => logo.remove());   // só aparece se tiveres posto o logótipo oficial na pasta icons
    return h('div', { class: 'stack legal' },
      h('p', { class: 'muted small' }, `Filmes v${VERSION} — projeto pessoal e privado, sem fins comerciais.`),
      h('div', { class: 'row wrap' }, h('a', { href: 'https://www.themoviedb.org', target: '_blank', rel: 'noopener noreferrer' }, logo),
        h('p', { class: 'small' }, 'Dados e imagens de filmes fornecidos por ', h('a', { href: 'https://www.themoviedb.org', target: '_blank', rel: 'noopener noreferrer' }, 'TMDB (The Movie Database)'), '.')),
      h('p', { class: 'small' }, h('strong', null, 'This product uses the TMDB API but is not endorsed or certified by TMDB.'),
        ' (Este produto usa a API do TMDB mas não é apoiado nem certificado pelo TMDB.)'),
      h('p', { class: 'small' }, 'Informação sobre onde ver (streaming, aluguer, compra): ', h('a', { href: 'https://www.justwatch.com', target: '_blank', rel: 'noopener noreferrer' }, 'JustWatch'), ', através do TMDB.'),
      h('p', { class: 'small', translate: 'no' }, L('Sons festivos: feitos por nós a partir de gravações de domínio público (CC0) de Kenney.nl, OpenGameArt (SubspaceAudio, TinyWorlds) e code4fukui — mudámos o tom e a velocidade, misturámo-las e juntámos filtros e eco.',
        'Festive sounds: made by us from public-domain (CC0) recordings by Kenney.nl, OpenGameArt (SubspaceAudio, TinyWorlds) and code4fukui — we changed their pitch and speed, layered them and added filters and echo.')),
      h('p', { class: 'small' }, 'Notas Tomatometer e Popcornmeter: ', h('a', { href: 'https://www.rottentomatoes.com', target: '_blank', rel: 'noopener noreferrer' }, 'Rotten Tomatoes'), ', através do ', h('a', { href: 'https://mdblist.com', target: '_blank', rel: 'noopener noreferrer' }, 'MDBList'), '.'),
      h('details', null, h('summary', null, 'Aviso legal'),
        h('ul', { class: 'small muted' },
          h('li', null, 'Esta app é um projeto pessoal, privado e gratuito, feito para uso próprio de duas pessoas. Não tem publicidade, não vende nada e não gera receitas.'),
          h('li', null, 'Não aloja, não transmite e não disponibiliza filmes nem séries. Só mostra informação sobre os filmes e links para serviços legais (TMDB, JustWatch e trailers oficiais no YouTube).'),
          h('li', null, 'Títulos, posters, imagens, descrições, logótipos e marcas pertencem aos respetivos donos e são mostrados através da API do TMDB, nos termos de uso dela.'),
          h('li', null, 'A app não é afiliada, patrocinada nem aprovada pela TMDB, JustWatch, YouTube, nem por nenhum serviço de streaming ou estúdio.'),
          h('li', null, 'O acesso é restrito a contas convidadas. Não são recolhidos dados de mais ninguém e não são partilhados com terceiros.'),
          h('li', null, 'Se és titular de direitos e queres que algum conteúdo seja retirado, abre um pedido (issue) no repositório do GitHub e será removido.'))));
  }
  async function showPairCode() {
    if (!online()) return toast('Precisas de internet.', 'warn');
    let code;
    try { code = await rpc('create_pairing_code'); } catch (e) { return toast(e.message, 'err'); }
    const left = h('div', { class: 'muted small' });
    const end = Date.now() + 10 * 60e3;
    const tick = () => { const s = Math.max(0, Math.round((end - Date.now()) / 1000)); left.textContent = s ? `Válido durante ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} · só serve uma vez` : 'Expirou — cria outro.'; if (!s) clearInterval(t); };
    const t = setInterval(tick, 1000); tick();
    modal('🔑 Código de emparelhamento', h('div', { class: 'stack center' },
      h('p', null, 'No dispositivo novo, entra com o teu utilizador e password. No ecrã de espera, toca em ', h('strong', null, '«Tenho um código de emparelhamento»'), ' e escreve:'),
      h('div', { class: 'invite-code' }, code), left,
      h('p', { class: 'muted tiny' }, '⚠️ Não envies este código a ninguém — quem o tiver (e a tua password) entra na tua conta.')), { onClose: () => clearInterval(t) });
  }
  function activityBox() {
    const box = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'A carregar…'));
    (async () => {
      let ev;
      try { ev = await q(sb.from('security_events').select('id,kind,detail,created_at').order('created_at', { ascending: false }).limit(25)); }
      catch { fill(box, h('p', { class: 'muted' }, '📴 Precisas de internet.')); return; }
      const ico = { dispositivo: '📱', alerta: '🚨', bloqueio: '⛔', convite: '🎟️', convite_lista: '📨', lista: '👥', admin: '👑', conta: '🎉' };
      fill(box, ev.length ? ev.map((e) => h('div', { class: `act ${e.kind}` }, h('span', { class: 'act-ico' }, ico[e.kind] || '•'),
        h('div', null, h('div', null, e.detail), h('div', { class: 'muted tiny' }, fmtDate(e.created_at)))))
        : h('p', { class: 'muted small' }, 'Ainda não há atividade.'),
        h('p', { class: 'muted tiny' }, 'Se vires algo que não reconheces (ex.: 🚨 tentativa de entrada), muda a password e revê os dispositivos.'));
    })();
    return box;
  }
  function adminBox() {
    const box = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'A carregar…'));
    const draw = async () => {
      let invites, people;
      try {
        [invites, people] = await Promise.all([
          q(sb.from('invites').select('id,note,created_at,expires_at,used_by,used_at,revoked').order('created_at', { ascending: false }).limit(30)),
          rpc('admin_members'),
        ]);
      } catch { fill(box, h('p', { class: 'muted' }, '📴 Precisas de internet.')); return; }
      const note = h('input', { placeholder: 'Para quem? (opcional, ex.: Rui)', maxlength: '60' });
      const active = invites.filter((i) => !i.used_by && !i.revoked && Date.parse(i.expires_at) > Date.now());
      fill(box,
        h('p', { class: 'muted small' }, 'Cria um convite e envia o código à pessoa. Ela abre a app, carrega em «Tenho um convite» e cria a conta. Cada código serve uma vez e expira em 7 dias.'),
        h('div', { class: 'row' }, note, h('button', { class: 'btn', onclick: async () => {
          try {
            const code = await rpc('create_invite', { p_note: note.value });
            const msg = `Convite para a app Filmes 🎬\n1) Abre https://igordator.github.io/filmes/\n2) Carrega em «Tenho um convite»\n3) Código: ${code}\n(serve uma vez e expira em 7 dias)`;
            modal('🎟️ Convite criado', h('div', { class: 'stack center' },
              h('p', null, 'Envia este código à pessoa. ', h('strong', null, 'Só aparece agora'), ' — não fica guardado em lado nenhum.'),
              h('div', { class: 'invite-code' }, code),
              h('div', { class: 'row center wrap' },
                h('button', { class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(msg); toast('📋 Mensagem copiada'); } catch { toast('Não deu para copiar — copia à mão.', 'warn'); } } }, '📋 Copiar mensagem'),
                navigator.share ? h('button', { class: 'btn ghost', onclick: () => navigator.share({ text: msg }).catch(() => {}) }, '📤 Partilhar') : null)));
            draw();
          } catch (e) { toast(e.message, 'err'); }
        } }, 'Criar convite')),
        active.length ? h('div', { class: 'stack' }, h('div', { class: 'lbl' }, `Convites ativos (${active.length})`),
          active.map((i) => h('div', { class: 'dev-row' },
            h('div', null, h('div', { class: 'dev-name' }, '🎟️ ', i.note ? h('span', { translate: 'no' }, i.note) : 'Convite'), h('div', { class: 'muted tiny' }, `Criado ${fmtDate(i.created_at)} · expira ${fmtDate(i.expires_at)}`)),
            h('button', { class: 'btn small danger ghost', onclick: async () => { try { await rpc('revoke_invite', { p_id: i.id }); toast('Convite cancelado'); draw(); } catch (e) { toast(e.message, 'err'); } } }, 'Cancelar')))) : null,
        h('div', { class: 'lbl' }, `Pessoas na app (${people.length})`),
        people.map((m) => h('div', { class: 'dev-row' },
          h('div', null, h('div', { class: 'dev-name' }, m.display_name || m.username, m.is_admin ? h('span', { class: 'tag' }, 'admin') : null),
            h('div', { class: 'muted tiny' }, `@${m.username || '?'} · ${plural(m.devices, 'dispositivo', 'dispositivos')} · desde ${fmtDate(m.created_at)}`)),
          m.user_id === S.uid ? null : h('button', { class: 'btn small danger ghost', onclick: async () => {
            if (!(await confirmBox(`Tirar ${m.display_name || m.username} da app? Perde o acesso a tudo de imediato.`, 'Tirar da app', true))) return;
            try { await rpc('remove_member', { p_user: m.user_id }); toast('Pessoa removida'); draw(); } catch (e) { toast(e.message, 'err'); }
          } }, 'Tirar'))));
    };
    draw();
    return box;
  }
  function devicesBox() {
    const box = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'A carregar…'));
    (async () => {
      let list;
      try { list = await q(sb.from('devices').select('id,name,created_at,last_used').order('last_used', { ascending: false })); }
      catch { fill(box, h('p', { class: 'muted' }, '📴 Precisas de internet para ver os dispositivos.')); return; }
      let blocks = 0;
      try { blocks = Number((await rpc('my_access')).blocks) || 0; } catch { /* sem rede */ }
      fill(box,
        h('button', { class: 'btn', onclick: showPairCode }, '➕ Adicionar dispositivo (código)'),
        blocks ? h('div', { class: 'banner off', style: { margin: '0' } },
          h('div', null, `⛔ ${plural(blocks, 'bloqueio ativo', 'bloqueios ativos')} (dispositivos/ligações que recusaste nas últimas 24 h).`),
          h('button', { class: 'btn small ghost', style: { 'margin-top': '8px' }, onclick: async () => {
            if (!(await confirmBox('Limpar os bloqueios? Faz isto só se recusaste um dispositivo teu por engano.', 'Limpar bloqueios'))) return;
            try { await rpc('clear_my_blocks'); toast('Bloqueios limpos'); S.views.definicoes.update(); } catch (e) { toast(e.message, 'err'); }
          } }, 'Limpar bloqueios')) : null,
        h('p', { class: 'muted small' }, 'Saber a tua password não chega para entrar: um dispositivo novo tem de ser aprovado aqui, num destes, escolhendo o número certo.'),
        list.map((d) => {
          const me = d.id === S.deviceId;
          return h('div', { class: `dev-row ${me ? 'me' : ''}` },
            h('div', null, h('div', { class: 'dev-name' }, `${/iPhone|Android|iPad/.test(d.name) ? '📱' : '💻'} ${d.name}`, me ? h('span', { class: 'tag' }, 'este') : null),
              h('div', { class: 'muted tiny' }, `Aprovado ${fmtDate(d.created_at)} · último uso ${fmtDate(d.last_used)}`)),
            h('button', { class: 'btn small danger ghost', onclick: async () => {
              if (!(await confirmBox(me ? 'Tirar o acesso a ESTE dispositivo? Vais sair e, para voltar, tens de o aprovar noutro.' : `Tirar o acesso a «${d.name}»? Fica bloqueado de imediato.`, 'Tirar acesso', true))) return;
              try { await rpc('remove_device', { p_id: d.id }); toast('Acesso removido'); if (me) logout(); else S.views.definicoes.update(); }
              catch (e) { toast(e.message, 'err'); }
            } }, 'Tirar acesso'));
        }),
        list.length > 1 ? h('button', { class: 'btn ghost', onclick: async () => {
          if (!(await confirmBox('Tirar o acesso a todos os outros dispositivos? Só este continua a funcionar.', 'Tirar a todos', true))) return;
          try { const n = await rpc('remove_other_devices'); await sb.auth.signOut({ scope: 'others' }).catch(() => {}); toast(`🛡️ ${plural(n, 'dispositivo removido', 'dispositivos removidos')}`); S.views.definicoes.update(); }
          catch (e) { toast(e.message, 'err'); }
        } }, '🛡️ Tirar acesso a todos os outros') : null);
    })();
    return box;
  }
  function securityBox() {
    const box = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'A carregar…'));
    (async () => {
      let factors = [], aal = 'aal1', acc;
      try {
        const { data } = await sb.auth.mfa.listFactors(); factors = (data && data.totp) || [];
        const a = await sb.auth.mfa.getAuthenticatorAssuranceLevel(); aal = (a.data && a.data.currentLevel) || 'aal1';
        acc = await rpc('my_access');
      } catch { fill(box, h('p', { class: 'muted' }, '📴 Precisas de internet para gerir a segurança.')); return; }
      const realEmail = hasRealEmail(S.email);
      const anyOn = factors.length || acc.mfa_email;
      const refresh = () => S.views.definicoes.update();
      fill(box,
        h('p', null, 'Estado: ', anyOn
          ? h('strong', { class: 'ok-text' }, '🔐 Ligada — ao entrar pede código')
          : h('strong', { class: 'warn-text' }, '🔓 Desligada — entras só com a password')),
        h('p', { class: 'muted small' }, 'É opcional. Se a ligares, ao entrar num dispositivo novo pedimos um código além da password.'),

        // ---- app autenticadora ----
        h('div', { class: 'opt' },
          h('div', { class: 'row between' }, h('strong', null, '📱 App autenticadora'),
            h('span', { class: factors.length ? 'ok-text' : 'muted' }, factors.length ? `ligada (${plural(factors.length, 'dispositivo', 'dispositivos')})` : 'desligada')),
          factors.map((f) => h('div', { class: 'row between' }, h('span', { class: 'small' }, `📱 ${f.friendly_name || 'Dispositivo'}`),
            h('button', { class: 'btn small danger ghost', onclick: async () => {
              if (!(await confirmBox('Remover este dispositivo? Se for o último, a app autenticadora fica desligada.', 'Remover', true))) return;
              const { error } = await sb.auth.mfa.unenroll({ factorId: f.id });
              if (error) toast(aal !== 'aal2' ? 'Para remover, entra na app com o código da app autenticadora.' : error.message, 'err', 6000);
              else { toast('Dispositivo removido'); refresh(); }
            } }, 'Remover'))),
          h('button', { class: `btn ${factors.length ? 'ghost small' : ''}`, onclick: () => enrollTotp(box) }, factors.length ? '＋ Adicionar outro dispositivo' : 'Ligar app autenticadora')),

        // ---- código por email ----
        h('div', { class: 'opt' },
          h('div', { class: 'row between' }, h('strong', null, '📧 Código por email'),
            h('span', { class: acc.mfa_email ? 'ok-text' : 'muted' }, acc.mfa_email ? 'ligado' : 'desligado')),
          !realEmail
            ? h('p', { class: 'muted small' }, 'Indisponível: esta conta usa só nome de utilizador (não tem email).')
            : acc.mfa_email
              ? h('button', { class: 'btn small danger ghost', onclick: async () => {
                  if (!(await confirmBox('Desligar o código por email?', 'Desligar', true))) return;
                  try { await rpc('disable_email_2fa'); toast('Código por email desligado'); refresh(); } catch (e) { toast(e.message, 'err'); }
                } }, 'Desligar')
              : h('button', { class: 'btn', onclick: () => enableEmail2fa(box) }, 'Ligar código por email'),
          realEmail ? h('p', { class: 'muted tiny' }, `Os códigos vêm de filmes.fpu@gmail.com para ${S.email}.`) : null),

        factors.length ? h('p', { class: 'muted small' }, '💡 Dica: liga a app autenticadora em 2 dispositivos (ou também o email) para nunca ficares trancado fora.') : null);
    })();
    return box;
  }
  async function enableEmail2fa(box) {
    if (!online()) return toast('Precisas de internet.', 'warn');
    const code = h('input', { class: 'code-input', inputmode: 'numeric', maxlength: '6', placeholder: '000000', autocomplete: 'one-time-code' });
    const err = h('p', { class: 'err' });
    try {
      const r = await callFn('email-code', { action: 'send', enable: true });
      fill(box,
        h('p', null, `📧 Enviámos um código para ${r.to}. Escreve-o aqui para confirmar que o email é teu (vê também o spam).`),
        h('form', { class: 'stack', onsubmit: async (e) => {
          e.preventDefault();
          try { await callFn('email-code', { action: 'verify', code: code.value.trim(), enable: true }); toast('📧 Código por email ligado'); S.views.definicoes.update(); }
          catch (e2) { err.textContent = e2.message; }
        } }, code, h('button', { class: 'btn', type: 'submit' }, 'Confirmar e ligar'), err),
        h('button', { class: 'link', onclick: () => S.views.definicoes.update() }, 'Cancelar'));
      code.focus();
    } catch (e) { toast(e.message, 'err', 6000); }
  }
  async function enrollTotp(box) {
    if (!online()) return toast('Precisas de internet.', 'warn');
    try {
      const { data: lf } = await sb.auth.mfa.listFactors();
      for (const f of ((lf && lf.all) || [])) if (f.factor_type === 'totp' && f.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: f.id });
    } catch { /* ignora */ }
    const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', issuer: 'Filmes', friendlyName: `Dispositivo ${new Date().toLocaleDateString('pt-PT')} ${Math.random().toString(36).slice(2, 6)}` });
    if (error) { toast(/aal2|AAL2/.test(error.message) ? 'Para adicionar outro dispositivo, entra com o código da app autenticadora.' : error.message, 'err', 6000); return; }
    const code = h('input', { class: 'code-input', inputmode: 'numeric', maxlength: '6', placeholder: '000000', autocomplete: 'one-time-code' });
    const err = h('p', { class: 'err' });
    const qr = typeof data.totp.qr_code === 'string' && data.totp.qr_code.startsWith('data:image/svg+xml') ? data.totp.qr_code : null;
    fill(box, 
      h('ol', { class: 'steps' },
        h('li', null, 'Abre uma app autenticadora: no iPhone podes usar a app Palavras-passe (ou Google/Microsoft Authenticator).'),
        h('li', null, 'Adiciona uma conta lendo este código QR:'),
      ),
      qr ? h('img', { class: 'qr', src: qr, alt: 'Código QR para a app autenticadora' }) : null,
      h('p', { class: 'muted small' }, 'Não dá para ler? Escreve esta chave: ', h('code', { class: 'secret' }, data.totp.secret)),
      h('p', null, '3. Escreve o código de 6 dígitos que aparece:'),
      h('form', { class: 'stack', onsubmit: async (e) => {
        e.preventDefault();
        const { error: vErr } = await sb.auth.mfa.challengeAndVerify({ factorId: data.id, code: code.value.trim() });
        if (vErr) { err.textContent = 'Código errado. Tenta o código seguinte.'; return; }
        toast('🔐 App autenticadora ativada!'); S.views.definicoes.update();
      } }, code, h('button', { class: 'btn', type: 'submit' }, 'Ativar'), err),
      h('button', { class: 'link', onclick: async () => { await sb.auth.mfa.unenroll({ factorId: data.id }); S.views.definicoes.update(); } }, 'Cancelar'));
    code.focus();
  }
  function passwordForm() {
    const p1 = h('input', { type: 'password', placeholder: 'Nova password (mín. 10 caracteres)', autocomplete: 'new-password' });
    const p2 = h('input', { type: 'password', placeholder: 'Repetir nova password', autocomplete: 'new-password' });
    return h('form', { class: 'stack', onsubmit: async (e) => {
      e.preventDefault();
      if (p1.value.length < 10) return toast('A password tem de ter pelo menos 10 caracteres.', 'warn');
      if ([/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(p1.value)).length < 2) return toast('Mistura pelo menos dois tipos: letras, maiúsculas, números ou símbolos.', 'warn');
      if (S.username && p1.value.toLowerCase().includes(S.username)) return toast('A password não pode conter o teu nome de utilizador.', 'warn');
      if (p1.value !== p2.value) return toast('As passwords não são iguais.', 'warn');
      const { error } = await sb.auth.updateUser({ password: p1.value });
      if (error) return toast(isNetErr(error) ? 'Precisas de internet.' : error.message, 'err');
      p1.value = ''; p2.value = ''; toast('🔑 Password mudada');
    } }, p1, p2, h('button', { class: 'btn', type: 'submit' }, 'Mudar password'));
  }
  function syncBox() {
    const n = queueSize();
    return h('div', { class: 'stack' },
      h('p', null, online() ? '🟢 Online — tudo sincroniza em tempo real.' : '📴 Offline — as alterações ficam guardadas neste dispositivo.'),
      h('p', { class: 'muted small' }, n ? `${plural(n, 'alteração', 'alterações')} à espera de envio.` : 'Nada por enviar.'),
      h('div', { class: 'row wrap' },
        h('button', { class: 'btn ghost', disabled: !online(), onclick: async () => { await syncNow(); toast('🔄 Sincronizado'); S.views.definicoes.update(); } }, '🔄 Sincronizar agora'),
        n ? h('button', { class: 'btn danger ghost', onclick: async () => {
          if (!(await confirmBox('Apagar as alterações offline que ainda não foram enviadas?', 'Apagar', true))) return;
          setQueue({ batches: [], ratings: [] }); render('nav');
        } }, 'Descartar alterações offline') : null));
  }

  /* --------------------------------- perfis --------------------------------- */
  function profileDialog(p, first = false) {
    const isNew = !p;
    if (!isNew && p.owner_id !== S.uid) {
      const close = modal(`${p.emoji} ${p.name}`, h('div', { class: 'stack' },
        h('p', null, `Lista de ${memberName(p.owner_id)}, partilhada contigo.`),
        h('p', { class: 'muted' }, `Membros: ${profileMemberIds(p.id).map(memberName).join(', ')}`),
        h('p', { class: 'muted small' }, 'Podes adicionar e mudar filmes à vontade. Só quem criou a lista pode mudar o nome ou a partilha.'),
        h('button', { class: 'btn danger ghost', onclick: async () => {
          if (!(await confirmBox(`Sair de «${p.name}»? Deixas de a ver.`, 'Sair da lista', true))) return;
          try { await rpc('set_profile_share', { p_profile: p.id, p_user: S.uid, p_shared: false }); close(); await loadAll(); }
          catch (e) { toast(isNetErr(e) ? 'Precisas de internet.' : e.message, 'err'); }
        } }, '🚪 Sair desta lista')));
      return;
    }
    const EMOJIS = ['🎬', '🍿', '❤️', '👻', '🚀', '😂', '🦸', '🎭', '🧸', '🔪', '🌙', '⭐', '🐉', '🌈'];
    const COLORS = ['#e50914', '#ff7a00', '#f5c518', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'];
    let emoji = (p && p.emoji) || '🍿';
    let color = (p && p.color) || COLORS[D().profiles.length % COLORS.length];
    const name = h('input', { value: (p && p.name) || (first ? 'Nós dois' : ''), maxlength: '40', placeholder: 'Ex.: Nós dois, Só eu, Terror…' });
    const emojiRow = h('div', { class: 'pick' });
    const colorRow = h('div', { class: 'pick' });
    const drawPick = () => {
      fill(emojiRow, ...EMOJIS.map((e) => h('button', { type: 'button', class: `pick-btn ${e === emoji ? 'on' : ''}`, onclick: () => { emoji = e; drawPick(); } }, e)));
      fill(colorRow, ...COLORS.map((c) => h('button', { type: 'button', class: `swatch ${c === color ? 'on' : ''}`, style: { background: c }, 'aria-label': `Cor ${c}`, onclick: () => { color = c; drawPick(); } })));
    };
    drawPick();
    const shareInput = h('input', { placeholder: 'Nome de utilizador (ex.: mariana)', autocapitalize: 'none', spellcheck: 'false', maxlength: '30' });
    const peopleBox = h('div', { class: 'stack' });
    const drawPeople = () => {
      if (isNew) { fill(peopleBox, h('p', { class: 'muted small' }, 'Depois de criares a lista, podes partilhá-la aqui.')); return; }
      const acc = profileMemberIds(p.id).filter((u) => u !== S.uid);
      const pen = pendingMemberIds(p.id);
      fill(peopleBox,
        acc.concat(pen).map((u) => h('div', { class: 'dev-row' },
          h('div', null, h('div', { class: 'dev-name' }, memberName(u), pen.includes(u) ? h('span', { class: 'tag warn' }, 'à espera') : null),
            h('div', { class: 'muted tiny' }, pen.includes(u) ? 'Ainda não aceitou o convite' : 'Pode ver e mexer nesta lista')),
          h('button', { type: 'button', class: 'btn small danger ghost', onclick: async () => {
            try { await rpc('set_profile_share', { p_profile: p.id, p_user: u, p_shared: false }); await loadAll(); drawPeople(); toast('Partilha removida'); }
            catch (e) { toast(e.message, 'err'); }
          } }, 'Tirar'))),
        h('div', { class: 'row' }, shareInput, h('button', { type: 'button', class: 'btn', onclick: async () => {
          const u = shareInput.value.trim().toLowerCase();
          if (!u) return;
          if (!online()) return toast('Precisas de internet.', 'warn');
          try {
            const r = await rpc('share_with_username', { p_profile: p.id, p_username: u });
            toast(r === 'already' ? 'Essa pessoa já está na lista.' : `📨 Convite enviado a ${u}`);
            shareInput.value = ''; await loadAll(); drawPeople();
          } catch (e) { toast(e.message, 'err'); }
        } }, 'Partilhar')),
        h('p', { class: 'muted small' }, '👥 Partilhada: todos podem mexer a qualquer altura — mesmo que os outros estejam desligados — e as alterações aparecem logo a todos. O que for feito sem internet vai a votação. A outra pessoa tem de aceitar o convite. 🔒 Sem ninguém: só tu vês.'));
    };
    drawPeople();
    const shareBox = peopleBox;
    const save = h('button', { class: 'btn', type: 'submit' }, isNew ? 'Criar lista' : 'Guardar');
    const form = h('form', { class: 'stack', onsubmit: async (e) => {
      e.preventDefault();
      const n = name.value.trim();
      if (!n) return toast('Dá um nome à lista.', 'warn');
      if (!online()) return toast('Precisas de internet para criar ou editar listas.', 'warn');
      save.disabled = true;
      try {
        let id = p && p.id;
        if (isNew) id = await rpc('create_profile', { p_name: n, p_emoji: emoji, p_color: color });
        else await rpc('update_profile', { p_profile: id, p_name: n, p_emoji: emoji, p_color: color });
        S.profileId = id; lsSet(K('profile'), id);
        close(); await loadAll();
        toast(isNew ? '✨ Lista criada' : 'Lista guardada');
      } catch (e2) { toast(e2.message, 'err'); save.disabled = false; }
    } },
      first ? h('p', { class: 'muted' }, 'Uma lista junta os filmes que querem ver e os que já viram. Qualquer um pode criar as listas que quiser (ex.: «Nós dois», «Só eu», «Terror») e escolher se a partilha ou não.') : null,
      h('label', { class: 'lbl' }, 'Nome', name),
      h('div', { class: 'lbl' }, 'Ícone'), emojiRow,
      h('div', { class: 'lbl' }, 'Cor'), colorRow,
      h('h3', null, 'Partilha'), shareBox,
      save,
      !isNew ? h('button', { type: 'button', class: 'btn danger ghost', onclick: async () => {
        if (!(await confirmBox(`Apagar «${p.name}» e todos os filmes dela? Não dá para desfazer.`, 'Apagar lista', true))) return;
        try { await rpc('delete_profile', { p_profile: p.id }); close(); S.profileId = null; await loadAll(); toast('Lista apagada'); }
        catch (e) { toast(isNetErr(e) ? 'Precisas de internet.' : e.message, 'err'); }
      } }, '🗑️ Apagar lista') : null);
    const close = modal(isNew ? '✨ Nova lista' : `Editar ${p.emoji} ${p.name}`, form);
    name.focus();
  }

  /* --------------------------------- arranque --------------------------------- */
  /* ------------------------------ temas festivos ------------------------------ */
  const festaName = (f) => L(f.name.pt, f.name.en);
  const festaHello = (f) => L(f.hello.pt, f.hello.en);
  const bare = (s) => String(s || '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase();
  const festaLocal = (f) => { const l = (f.local && f.local[COUNTRY]) || ''; return l && !bare(festaHello(f)).includes(bare(l)) ? l : ''; };
  const isFlag = (s) => /^[\u{1F1E6}-\u{1F1FF}]{2}$/u.test(s || '');
  function miniFlag(c) {
    const el = h('span', { class: 'mini-flag', 'aria-hidden': 'true' });
    el.style.background = c.mini || `linear-gradient(90deg, ${c.colors.join(', ')})`;
    return el;
  }
  const festaIcon = (f) => (isFlag(f.chip) ? miniFlag(CTRY) : f.chip);
  function setupFestas() {
    if (!FEST) return;
    const pref = lsGet('filmes.festas', 'on');
    if (pref === 'off') return;
    const f = FEST.current(COUNTRY);
    if (!f) return;
    S.festa = f;
    FEST.start(f, { country: COUNTRY, motion: pref !== 'calm', sound: lsGet('filmes.sons', 'on') !== 'off' });
    // Passagem de ano com a app aberta: espetáculo à meia-noite
    const c = FEST.countdown(f);
    if (f.id === 'ano-novo' && c && c.ms > 0 && c.ms < 864e5) {
      setTimeout(() => { FEST.celebrate(); setTimeout(() => FEST.celebrate(), 900); toast(L(`🥂 Feliz ${c.target.getFullYear()}!`, `🥂 Happy ${c.target.getFullYear()}!`)); render(); }, c.ms);
    }
  }
  // Saudação da festa + contagem decrescente
  function festaHelloEl() {
    const f = S.festa;
    const cd = h('span', { class: 'cd' });
    const upd = () => {
      const c = FEST.countdown(f, new Date());
      if (!c || c.past) { cd.hidden = true; return; }
      cd.hidden = false;
      const yr = c.target.getFullYear();
      if (f.id === 'ano-novo' && c.ms > 0 && c.ms < 864e5) {
        const hh = Math.floor(c.ms / 36e5), mm = Math.floor((c.ms % 36e5) / 6e4);
        cd.textContent = L(`⏳ ${hh}h ${String(mm).padStart(2, '0')}min para ${yr}`, `⏳ ${hh}h ${String(mm).padStart(2, '0')}min to ${yr}`);
      } else if (c.today) cd.textContent = f.id === 'ano-novo' ? L(`🥂 Feliz ${yr}!`, `🥂 Happy ${yr}!`) : L('🎉 É hoje!', "🎉 It's today!");
      else if (c.days === 1) cd.textContent = L('⏳ É amanhã!', "⏳ It's tomorrow!");
      else cd.textContent = L(`⏳ Faltam ${c.days} dias`, `⏳ ${c.days} days to go`);
    };
    upd();
    clearInterval(S.cdTimer);
    S.cdTimer = setInterval(() => { if (!cd.isConnected) { clearInterval(S.cdTimer); return; } upd(); }, 20000);
    return h('div', { class: 'festa-hello', translate: 'no' }, h('span', null, festaHello(f)),
      // a frase «à moda do país» (na língua de lá): com a bandeirinha para se perceber que é de propósito
      festaLocal(f) ? h('span', { class: 'lp', title: L(`Como se diz ${countryIn()}`, `How they say it ${countryIn()}`) }, miniFlag(CTRY), festaLocal(f)) : null, cd);
  }
  function applyFestaHeader() {
    const top = $('.top');
    if (!top) return;
    const old = $('#festa-chip'); if (old) old.remove();
    if (!FEST || !S.festa) { if (FEST) FEST.decorate(null); return; }
    const f = S.festa;
    const chip = h('button', { id: 'festa-chip', class: 'festa-chip', title: festaName(f), 'aria-label': festaName(f), translate: 'no',
      onclick: (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        FEST.celebrate(r.left + r.width / 2, r.bottom + 12);
        toast(`${festaHello(f)}${festaLocal(f) ? ` — ${festaLocal(f)}` : ''}`);
      } }, festaIcon(f));
    top.insertBefore(chip, $('#net'));
    FEST.decorate(top);
  }
  function previewFesta(f) {
    if (!FEST) return;
    S.festa = f;
    FEST.start(f, { country: COUNTRY, motion: lsGet('filmes.festas', 'on') !== 'calm', sound: lsGet('filmes.sons', 'on') !== 'off' });
    applyFestaHeader();
    go('inicio');
    toast(`${festaHello(f)}`);
  }
  // Fila «filmes para esta época» no Início
  // nome da seleção de filmes de uma festa (ex.: «🎄 Natal», «🎬 Cinema português»)
  const festaMoviesLabel = (f) => (f.movies.country
    ? `🎬 ${L('Cinema', 'Movies')} ${L(FEST.COUNTRIES[f.movies.country].ofPt, `from ${FEST.COUNTRIES[f.movies.country].en}`)}`
    : `${isFlag(f.chip) ? '🎉' : f.chip} ${festaName(f)}`);
  // abre o Explorar com os filmes desta festa (e os botões de género para filtrar)
  function openFestaMovies(f) { S.exploreFesta = f; S.exploreKind = 'movie'; go('explorar'); }
  function festaRail() {
    const f = S.festa;
    if (!f || !f.movies) return null;
    const key = `filmes.festaFilmes.${f.id}.${LANG}.${COUNTRY}`;
    const c = lsGet(key, null);
    if ((!c || Date.now() - c.at > 864e5) && online() && !S.festaLoading && Date.now() - (S.festaFailAt || 0) > 10 * 60e3) {
      S.festaLoading = true;
      callFn('tmdb', { lang: LANG, region: COUNTRY, action: 'festa', ...f.movies })
        .then((r) => { lsSet(key, { at: Date.now(), items: (r.results || []).slice(0, 20) }); render(); })
        .catch(() => { S.festaFailAt = Date.now(); })
        .finally(() => { S.festaLoading = false; });
    }
    const items = c ? c.items : [];
    if (!items.length) return null;
    const title = f.movies.country
      ? `🎬 ${L('Cinema', 'Movies')} ${L(FEST.COUNTRIES[f.movies.country].ofPt, `from ${FEST.COUNTRIES[f.movies.country].en}`)} · ${festaName(f)}`
      : `${isFlag(f.chip) ? '🎉' : f.chip} ${L('Para esta época', 'For the season')}: ${festaName(f)}`;
    const r = rail(title, items.map((it) => tmdbCard(it, { ctx: 'h-fe' })), () => openFestaMovies(f), L('Ver mais', 'See more'));
    r.setAttribute('translate', 'no');
    return r;
  }
  function countryBox() {
    const sel = h('select', { 'aria-label': L('País', 'Country'), onchange: () => { lsSet('filmes.country', sel.value); location.reload(); } },
      ...Object.entries(FEST ? FEST.COUNTRIES : { PT: CTRY }).map(([k, c]) => h('option', { value: k }, L(c.pt, c.en))));
    sel.value = COUNTRY;
    return h('div', { class: 'stack', translate: 'no' },
      h('p', { class: 'muted small' }, L('Muda os filmes nos cinemas, as estreias, onde ver e as festas da app.', 'Changes the movies in cinemas, releases, where to watch and the app\'s festivities.')),
      sel);
  }
  function festasBox() {
    if (!FEST) return h('p', { class: 'muted small' }, '—');
    const pref = lsGet('filmes.festas', 'on');
    const set = (v) => { lsSet('filmes.festas', v); location.reload(); };
    const snd = lsGet('filmes.sons', 'on') !== 'off';
    const setSnd = (on) => { lsSet('filmes.sons', on ? 'on' : 'off'); FEST.setSound(on); if (on && S.festa) FEST.celebrate(); render(); };
    const now = new Date();
    const fmt = (d) => d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
    const rows = FEST.upcoming(COUNTRY, now).slice(0, 10).map(({ f, a, b }) => {
      const isNow = now >= a && now <= new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1);
      return h('div', { class: `festa-row ${isNow ? 'now' : ''}` },
        h('span', { class: 'fe' }, festaIcon(f)),
        h('div', { class: 'fn' }, h('div', null, festaName(f)), h('div', { class: 'fd' }, +a === +b ? fmt(a) : `${fmt(a)} – ${fmt(b)}`, isNow ? ` · ${L('agora', 'now')} ✨` : '')),
        f.movies ? h('button', { class: 'btn ghost small', title: L('Filmes para esta festa', 'Movies for this festivity'), 'aria-label': L(`Filmes para ${festaName(f)}`, `Movies for ${festaName(f)}`), onclick: () => openFestaMovies(f) }, '🎬') : null,
        pref === 'off' ? null : h('button', { class: 'btn ghost small', onclick: () => previewFesta(f) }, L('Experimentar', 'Try it')));
    });
    return h('div', { class: 'stack', translate: 'no' },
      h('p', { class: 'muted small' }, L(`Perto das festas ${countryIn()}, a app muda de cor e ganha efeitos discretos — toca no fundo ou no botão da festa lá em cima.`,
        `Around festivities ${countryIn()}, the app changes colour and gets subtle effects — tap the background or the festive button at the top.`)),
      h('div', { class: 'seg' },
        h('button', { class: pref === 'on' ? 'on' : '', onclick: () => set('on') }, L('✨ Com efeitos', '✨ Animated')),
        h('button', { class: pref === 'calm' ? 'on' : '', onclick: () => set('calm') }, L('🎨 Só cores', '🎨 Colours only')),
        h('button', { class: pref === 'off' ? 'on' : '', onclick: () => set('off') }, L('🚫 Desligados', '🚫 Off'))),
      pref === 'off' ? null : h('div', { class: 'seg' },
        h('button', { class: snd ? 'on' : '', onclick: () => setSnd(true) }, L('🔊 Com som', '🔊 Sound on')),
        h('button', { class: snd ? '' : 'on', onclick: () => setSnd(false) }, L('🔇 Sem som', '🔇 Muted'))),
      pref === 'off' ? null : h('p', { class: 'muted tiny' }, L('Os sons só tocam quando tocas no fundo, nas decorações ou no botão da festa — nunca sozinhos.', 'Sounds only play when you tap the background, the decorations or the festive button — never on their own.')),
      h('div', { class: 'field-label small' }, L('⚡ Desempenho', '⚡ Performance')),
      (() => {
        const lp = lsGet('filmes.lite', 'auto'), on = document.documentElement.classList.contains('lite');
        const setLite = (v) => { lsSet('filmes.lite', v); location.reload(); };
        return [h('div', { class: 'seg' },
          h('button', { class: lp === 'auto' ? 'on' : '', onclick: () => setLite('auto') }, L('🤖 Automático', '🤖 Automatic')),
          h('button', { class: lp === 'on' ? 'on' : '', onclick: () => setLite('on') }, L('🪶 Leve', '🪶 Light')),
          h('button', { class: lp === 'off' ? 'on' : '', onclick: () => setLite('off') }, L('💎 Completo', '💎 Full'))),
        h('p', { class: 'muted tiny' }, L(`Agora: ${on ? 'modo leve' : 'modo completo'}. O modo leve mantém os efeitos, mas desenha-os de forma mais económica — mais fluido e gasta menos bateria nos telemóveis.`,
          `Now: ${on ? 'light mode' : 'full mode'}. Light mode keeps the effects but draws them more economically — smoother and easier on the battery on phones.`))];
      })(),
      h('div', { class: 'festa-list' }, rows.length ? rows : h('p', { class: 'muted small' }, '—')));
  }

  // Tradutor da interface (PT → EN): troca os textos no ecrã usando o dicionário em i18n.js
  function setupTranslator() {
    if (LANG !== 'en-US' || !window.FILMES_I18N) return;
    const D = window.FILMES_I18N.en;
    const exact = new Map(Object.entries(D.exact));
    const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // regras mais específicas (mais texto fixo) primeiro, para uma genérica não "apanhar" a frase errada
    const lit = (pt) => pt.replace(/\$\{[^}]*\}/g, '').length;
    const pats = [...D.patterns].sort((x, y) => lit(y[0]) - lit(x[0]))
      .map(([pt, en]) => [new RegExp('^' + pt.split(/\$\{[^}]*\}/).map(esc).join('(.+?)') + '$', 's'), en]);
    const word = (g) => { const m = g.match(/^(\d+) (.+)$/); return m && D.words[m[2]] ? `${m[1]} ${D.words[m[2]]}` : null; };
    const trGroup = (g) => exact.get(g.trim()) ?? word(g) ?? g;
    const tr = (txt) => {
      const core = txt.trim();
      if (!core || core.length > 400) return txt;
      let out = exact.get(core);
      if (out === undefined) {
        out = word(core);
        if (out === null) {
          out = undefined;
          for (const [re, en] of pats) { const m = core.match(re); if (m) { out = en.replace(/\{(\d)\}/g, (_, i) => trGroup(m[+i] || '')); break; } }
        }
      }
      if (out === undefined) return txt;
      return txt.slice(0, txt.indexOf(core)) + out + txt.slice(txt.indexOf(core) + core.length);
    };
    const skip = (el) => !el || (el.closest && el.closest('[translate="no"], script, style, textarea, code'));
    const noTr = (el) => !el || (el.closest && el.closest('[translate="no"]'));
    const trText = (n) => { if (skip(n.parentElement)) return; const v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; };
    const ATTRS = ['placeholder', 'title', 'aria-label'];
    const trAttrs = (el) => { if (noTr(el)) return; for (const a of ATTRS) { const v = el.getAttribute(a); if (v) { const t = tr(v); if (t !== v) el.setAttribute(a, t); } } };
    const walk = (root) => {
      if (root.nodeType === 3) return trText(root);
      if (root.nodeType !== 1 || root instanceof SVGElement || root.tagName === 'CANVAS' || noTr(root)) return;   // desenhos não têm texto para traduzir
      trAttrs(root);
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
        { acceptNode: (n) => (n instanceof SVGElement ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
      for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) trText(n); else trAttrs(n); }
    };
    new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === 'childList') m.addedNodes.forEach(walk);
        else if (m.type === 'characterData') trText(m.target);
        else if (m.type === 'attributes') trAttrs(m.target);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    walk(document.body);
  }
  // As traduções (inglês) só se descarregam para quem usa a app em inglês
  const loadI18n = () => (LANG !== 'en-US' || window.FILMES_I18N ? Promise.resolve() : new Promise((ok) => {
    const s = document.createElement('script');
    s.src = 'i18n.js'; s.onload = ok; s.onerror = ok;
    document.head.append(s);
  }));
  // Atualizações: a app abre logo com a versão guardada; quando há uma nova, descarrega-se sozinha em segundo plano.
  function setupUpdates() {
    if (!('serviceWorker' in navigator)) return;
    const hadController = !!navigator.serviceWorker.controller, born = Date.now();
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      // a app no iPhone fica "acordada" dias seguidos: ao voltar a ela, vê se há versão nova (no máximo 1×/30 min)
      let last = Date.now();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && Date.now() - last > 30 * 60e3 && online()) { last = Date.now(); reg.update().catch(() => {}); }
      });
    }).catch(() => {});
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;                      // primeira instalação: nada a fazer
      const apply = () => { if (!reloading) { reloading = true; location.reload(); } };
      if (Date.now() - born < 6000 && !$('.modal-wrap')) return apply();   // ainda a abrir → muda já, ninguém nota
      showUpdateBar(apply);
    });
  }
  function showUpdateBar(apply) {
    if ($('.update-bar')) return;
    const bar = h('div', { class: 'update-bar', role: 'status' },
      h('span', null, '✨ Há uma versão nova da app'),
      h('button', { class: 'btn small', onclick: apply }, 'Atualizar'),
      h('button', { class: 'icon-btn', 'aria-label': 'Fechar', onclick: () => bar.remove() }, '✕'));
    document.body.append(bar);
    // se a app for para segundo plano, atualiza sozinha (quando voltares já está nova)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && !$('.modal-wrap')) apply(); }, { once: true });
  }
  // Modo leve: telemóveis/tablets (ecrã tátil) e qualquer aparelho que se mostre lento.
  // Tira os desfoques por trás e as animações contínuas; a neve/decorações ficam mais leves (ver festas.js).
  function setupLite() {
    const root = document.documentElement;
    const pref = lsGet('filmes.lite', 'auto');                     // 'auto' | 'on' | 'off'
    const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
    if (pref === 'on' || (pref === 'auto' && touch)) root.classList.add('lite');
    if (pref !== 'auto' || root.classList.contains('lite')) return;
    // computador: mede os primeiros segundos; se estiver a "arrastar", passa a leve sozinho
    let n = 0, t0 = 0, slow = 0;
    const probe = (t) => {
      if (document.hidden) { t0 = 0; n = 0; requestAnimationFrame(probe); return; }
      if (!t0) t0 = t;
      n++;
      if (t - t0 < 2500) { requestAnimationFrame(probe); return; }
      const fps = (n * 1000) / (t - t0);
      if (fps < 40 && ++slow < 2) { n = 0; t0 = 0; requestAnimationFrame(probe); return; }   // confirma duas vezes
      if (fps < 40) root.classList.add('lite');
    };
    setTimeout(() => requestAnimationFrame(probe), 4000);
  }
  async function boot() {
    setupLite();
    await loadI18n();
    setupTranslator();
    setupFestas();
    setupUpdates();
    // Sem internet: abre com o que está guardado no dispositivo, mesmo que a sessão já tenha expirado
    // (renova-se sozinha quando voltar a internet).
    if (!online()) {
      const raw = lsGet('filmes-auth', null);
      const u = raw && (raw.user || (raw.currentSession && raw.currentSession.user));
      if (u && u.id) {
        S.uid = u.id; S.email = u.email;
        if (loadCache()) return enterApp();
      }
    }
    let data;
    try { ({ data } = await sb.auth.getSession()); } catch { data = {}; }
    if (!data.session) return showLogin();
    afterLogin(data.session);
  }
  boot();
})();
