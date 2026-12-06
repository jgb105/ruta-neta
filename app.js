/* Ruta Neta · costos y ganancias reales de tus viajes de reparto
   Datos: Supabase (si config.js tiene URL y clave) o el propio teléfono (modo local). */
'use strict';
(() => {
  const VERSION = '1.0.0';
  const CFG = window.RUTA_CONFIG || {};
  const CLOUD = !!(CFG.supabaseUrl && CFG.supabaseKey && window.supabase);
  const sb = CLOUD ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'rutaneta-auth' }
  }) : null;
  const DEMO = location.hash.includes('demo');

  // ───────── Valores por defecto (editables en Ajustes) ─────────
  const DEFAULTS = {
    auto: { nombre: 'Haval Jolion 2025', version: 'Deluxe 1.5T', color: 'Negro' },
    combustible: '95',
    precio_litro: 1540,       // aprox. RM dic-2026; se actualiza solo al registrar una carga
    rendimiento: 9.5,         // km/l ciudad estimado (homologado 10,2; reparto con muchas paradas rinde menos)
    desgaste_km: 25,          // $/km: mantenciones + neumáticos (estimado, ajustable)
    incluir_desgaste: true,
    tarifas: [
      { comuna: 'Peñalolén', valor: 3400 },
      { comuna: 'La Florida', valor: 3400 },
      { comuna: 'La Reina', valor: 4000 },
      { comuna: 'Ñuñoa', valor: 4000 },
      { comuna: 'Las Condes', valor: 4000 },
      { comuna: 'Santiago Centro', valor: 4000 }
    ],
    plataformas: ['Booster'],
    tema: 'system',
    foto_recorte: false
  };
  const JCOLS = ['id','fecha','plataforma','km_inicio','km_fin','hora_inicio','hora_fin','vueltas','pedidos','tarifas','personales','propinas','peajes','otros_gastos','precio_litro','rendimiento','desgaste_km','notas','created_at','updated_at'];
  const CCOLS = ['id','fecha','odometro','monto','precio_litro','litros','tanque_lleno','notas','created_at','updated_at'];

  // ───────── Utilidades ─────────
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clone = o => JSON.parse(JSON.stringify(o));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  const nowISO = () => new Date().toISOString();
  const pad = n => String(n).padStart(2, '0');
  const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const toDate = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  const nf0 = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 });
  const fmtN = (n, d = 0) => (n == null || !isFinite(n)) ? '—' : (d ? nf1 : nf0).format(n);
  const fmt$ = n => (n == null || !isFinite(n)) ? '—' : (n < 0 ? '−$' : '$') + nf0.format(Math.abs(Math.round(n)));
  const fmtDate = s => toDate(s).toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' });
  const fmtDateLong = s => { const t = toDate(s).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }); return t.charAt(0).toUpperCase() + t.slice(1); };
  const num = v => (v == null || v === '' || !isFinite(+v)) ? 0 : +v;
  const parseInt0 = v => { const d = String(v ?? '').replace(/[^\d-]/g, ''); return d === '' || d === '-' ? null : parseInt(d, 10); };
  const parseDec = v => {
    let s = String(v ?? '').trim().replace(/[^\d.,-]/g, '');
    if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = parseFloat(s); return isFinite(n) ? n : null;
  };
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }
  };

  // ───────── Íconos (trazo estilo SF Symbols) ─────────
  const I = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
    fuel: '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10"/><path d="M14 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V8l-3-3"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    cloud: '<path d="M7 18a5 5 0 0 1-.6-9.96A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/>',
    cloudOff: '<path d="M3 3l18 18M9.5 5.4A6 6 0 0 1 18 9a4.5 4.5 0 0 1 2.3 7.3M16 18H7a5 5 0 0 1-1.7-9.7"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 2.5 17.5A2 2 0 0 0 4.2 20.5h15.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h8.5a3.5 3.5 0 0 0 0-7h-9a3.5 3.5 0 0 1 0-7H16"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.9-3.9M4 4v4h4M4 13a8 8 0 0 0 14.9 3.9M20 20v-4h-4"/>',
    gauge: '<path d="M4.5 18a9 9 0 1 1 15 0"/><path d="M12 13l4-4"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>'
  };
  const ico = (n, extra = '') => `<svg class="i" ${extra} viewBox="0 0 24 24">${I[n] || ''}</svg>`;

  // ───────── Estado ─────────
  const S = {
    user: null, ajustes: clone(DEFAULTS), foto: null, jornadas: [], cargas: [],
    tab: 'jornada', actualId: null, periodo: 'semana', sync: CLOUD ? 'ok' : 'local', gyro: false
  };
  let outbox = [];
  const cacheKey = () => CLOUD ? `rutaneta.cache.${S.user?.id}` : 'rutaneta.local';
  const outboxKey = () => `rutaneta.outbox.${S.user?.id}`;
  const aj = () => S.ajustes;

  function mergeAjustes(data) {
    const a = Object.assign(clone(DEFAULTS), data || {});
    a.auto = Object.assign(clone(DEFAULTS.auto), (data && data.auto) || {});
    if (!Array.isArray(a.tarifas) || !a.tarifas.length) a.tarifas = clone(DEFAULTS.tarifas);
    if (!Array.isArray(a.plataformas) || !a.plataformas.length) a.plataformas = clone(DEFAULTS.plataformas);
    return a;
  }
  function persistLocal() {
    if (DEMO) return;
    const ok = store.set(cacheKey(), { ajustes: S.ajustes, foto: S.foto, jornadas: S.jornadas, cargas: S.cargas });
    if (!ok && S.foto) store.set(cacheKey(), { ajustes: S.ajustes, foto: null, jornadas: S.jornadas, cargas: S.cargas });
  }
  function loadCache() {
    const c = store.get(cacheKey(), null);
    if (!c) return false;
    S.ajustes = mergeAjustes(c.ajustes); S.foto = c.foto || null;
    S.jornadas = c.jornadas || []; S.cargas = c.cargas || [];
    return true;
  }

  // ───────── Sincronización con Supabase (cola tolerante a cortes de señal) ─────────
  const pick = (o, cols) => { const r = {}; cols.forEach(c => { if (o[c] !== undefined) r[c] = o[c]; }); return r; };
  function enqueue(op) {
    if (!CLOUD || DEMO) { persistLocal(); setSync('local'); return; }
    const key = op.t + ':' + (op.id || op.row?.id || op.row?.user_id);
    outbox = outbox.filter(o => (o.t + ':' + (o.id || o.row?.id || o.row?.user_id)) !== key || (op.op === 'up' && o.op === 'up' && op.t === 'ajustes' && o.row.foto !== undefined && op.row.foto === undefined));
    outbox.push(op);
    store.set(outboxKey(), outbox);
    persistLocal();
    flush();
  }
  let flushing = false, lastErrMsg = '';
  async function flush() {
    if (!CLOUD || !S.user || flushing || !outbox.length) { if (CLOUD && !outbox.length) setSync('ok'); return; }
    flushing = true; setSync('saving');
    try {
      while (outbox.length) {
        const op = outbox[0];
        const r = op.op === 'up'
          ? await sb.from(op.t).upsert(op.row, { onConflict: op.t === 'ajustes' ? 'user_id' : 'id' })
          : await sb.from(op.t).delete().eq('id', op.id);
        if (r.error) throw r.error;
        outbox.shift(); store.set(outboxKey(), outbox);
      }
      setSync('ok'); lastErrMsg = '';
    } catch (e) {
      setSync('pending');
      const msg = e && e.message || String(e);
      if (navigator.onLine && msg !== lastErrMsg && !/fetch|network|load failed/i.test(msg)) { toast('No se pudo guardar en la nube: ' + msg); }
      lastErrMsg = msg;
    } finally { flushing = false; }
  }
  setInterval(() => { if (outbox.length) flush(); }, 30000);
  addEventListener('online', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && outbox.length) flush(); });

  function saveJornada(j) { j.updated_at = nowISO(); enqueue({ t: 'jornadas', op: 'up', row: { ...pick(j, JCOLS), user_id: S.user?.id } }); }
  const saveJornadaSoon = (() => { const m = {}; return j => { setSync(CLOUD ? 'saving' : 'local'); clearTimeout(m[j.id]); m[j.id] = setTimeout(() => saveJornada(j), 600); }; })();
  function saveCarga(c) { c.updated_at = nowISO(); enqueue({ t: 'cargas', op: 'up', row: { ...pick(c, CCOLS), user_id: S.user?.id } }); }
  function saveAjustes(withFoto) {
    const row = { user_id: S.user?.id, data: S.ajustes, updated_at: nowISO() };
    if (withFoto) row.foto = S.foto;
    enqueue({ t: 'ajustes', op: 'up', row });
  }
  const saveAjustesSoon = debounce(() => saveAjustes(false), 700);
  function removeRow(t, id) { enqueue({ t, op: 'del', id }); }

  async function loadCloud() {
    loadCache();
    outbox = store.get(outboxKey(), []);
    render();
    try {
      const [a, j, c] = await Promise.all([
        sb.from('ajustes').select('data,foto').maybeSingle(),
        sb.from('jornadas').select('*').order('fecha', { ascending: false }).limit(2000),
        sb.from('cargas').select('*').order('fecha', { ascending: false }).limit(2000)
      ]);
      const err = a.error || j.error || c.error;
      if (err) throw err;
      S.ajustes = mergeAjustes(a.data?.data); S.foto = a.data?.foto || null;
      S.jornadas = (j.data || []).map(r => pick(r, JCOLS));
      S.cargas = (c.data || []).map(r => pick(r, CCOLS));
      // aplica cambios locales que aún no subían
      outbox.forEach(op => {
        if (op.t === 'ajustes' && op.op === 'up') { S.ajustes = mergeAjustes(op.row.data); if (op.row.foto !== undefined) S.foto = op.row.foto; return; }
        const list = op.t === 'jornadas' ? S.jornadas : S.cargas;
        if (op.op === 'del') { const i = list.findIndex(x => x.id === op.id); if (i >= 0) list.splice(i, 1); }
        else { const i = list.findIndex(x => x.id === op.row.id); const row = pick(op.row, op.t === 'jornadas' ? JCOLS : CCOLS); if (i >= 0) list[i] = row; else list.push(row); }
      });
      persistLocal();
      if (!a.data) saveAjustes(false);
      flush();
    } catch (e) {
      setSync('pending');
      const msg = e && e.message || String(e);
      if (/relation|does not exist|schema cache/i.test(msg)) toast('Falta crear las tablas: ejecuta supabase/schema.sql en Supabase.');
    }
    render();
  }

  // ───────── Cálculos ─────────
  function horas(j) {
    if (!j.hora_inicio || !j.hora_fin) return null;
    const [h1, m1] = j.hora_inicio.split(':').map(Number), [h2, m2] = j.hora_fin.split(':').map(Number);
    let mins = (h2 * 60 + m2) - (h1 * 60 + m1); if (mins <= 0) mins += 1440;
    return mins / 60;
  }
  function tarifaDe(j, comuna) {
    if (j.tarifas && j.tarifas[comuna] != null) return num(j.tarifas[comuna]);
    const t = aj().tarifas.find(x => x.comuna === comuna); return t ? num(t.valor) : 0;
  }
  function calc(j) {
    const a = aj();
    const ini = j.km_inicio, fin = j.km_fin;
    const kmTotal = (ini != null && fin != null && fin >= ini) ? fin - ini : 0;
    const kmPers = (j.personales || []).reduce((s, p) => s + num(p.km), 0);
    const kmTrab = Math.max(0, kmTotal - kmPers);
    const rend = num(j.rendimiento) || num(a.rendimiento) || 1;
    const precio = num(j.precio_litro) || num(a.precio_litro);
    const desgKm = j.desgaste_km != null ? num(j.desgaste_km) : num(a.desgaste_km);
    const litros = kmTrab / rend;
    const bencina = litros * precio;
    const bencinaPers = kmPers / rend * precio;
    let pedidos = 0, ingPed = 0;
    Object.entries(j.pedidos || {}).forEach(([c, n]) => { n = num(n); pedidos += n; ingPed += n * tarifaDe(j, c); });
    const ingresos = ingPed + num(j.propinas);
    const otros = num(j.peajes) + num(j.otros_gastos);
    const neto = ingresos - bencina - otros;
    const desgaste = kmTrab * desgKm;
    const incluir = a.incluir_desgaste !== false;
    const netoReal = incluir ? neto - desgaste : neto;
    const h = horas(j);
    return {
      kmTotal, kmPers, kmTrab, litros, bencina, bencinaPers, pedidos, ingPed, ingresos, otros, neto, desgaste, netoReal, incluir,
      h, porHora: h ? netoReal / h : null, porPedido: pedidos ? netoReal / pedidos : null,
      costoKm: kmTrab ? (bencina + (incluir ? desgaste : 0)) / kmTrab : (precio / rend + (incluir ? desgKm : 0)),
      kmPorPedido: pedidos ? kmTrab / pedidos : null, rend, precio, desgKm
    };
  }
  const odometro = () => Math.max(0, ...S.jornadas.flatMap(j => [num(j.km_fin), num(j.km_inicio)]), ...S.cargas.map(c => num(c.odometro)));
  const litrosDe = c => num(c.litros) || (num(c.monto) && num(c.precio_litro) ? num(c.monto) / num(c.precio_litro) : 0);
  function rendimientoMedido() {
    const list = S.cargas.filter(c => num(c.odometro) > 0).sort((a, b) => num(a.odometro) - num(b.odometro));
    let last = null, acc = 0, km = 0, lt = 0, n = 0;
    for (const c of list) {
      if (!last) { if (c.tanque_lleno) { last = c; acc = 0; } continue; }
      acc += litrosDe(c);
      if (c.tanque_lleno) { if (acc > 0) { km += num(c.odometro) - num(last.odometro); lt += acc; n++; } last = c; acc = 0; }
    }
    return n && lt ? { kmpl: km / lt, n, km, lt } : null;
  }
  function periodoRango(p) {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    if (p === 'semana') { const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return d; }
    if (p === 'mes') return new Date(d.getFullYear(), d.getMonth(), 1);
    if (p === 'anio') return new Date(d.getFullYear(), 0, 1);
    return null;
  }
  const sortJ = list => list.slice().sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.created_at || '').localeCompare(a.created_at || ''));

  // ───────── Jornada actual ─────────
  function currentJornada() {
    if (S.actualId) { const j = S.jornadas.find(x => x.id === S.actualId); if (j) return j; }
    const t = todayStr();
    const hoy = sortJ(S.jornadas).find(j => j.fecha === t);
    if (hoy) { S.actualId = hoy.id; return hoy; }
    const abierta = sortJ(S.jornadas).find(j => j.km_fin == null && (Date.now() - toDate(j.fecha)) < 2 * 864e5);
    if (abierta) { S.actualId = abierta.id; return abierta; }
    return null;
  }
  function snapshotParams(j) {
    const a = aj();
    j.precio_litro = num(a.precio_litro); j.rendimiento = num(a.rendimiento); j.desgaste_km = num(a.desgaste_km);
    j.tarifas = Object.fromEntries(a.tarifas.map(t => [t.comuna, num(t.valor)]));
  }
  function nuevaJornada() {
    const j = {
      id: uuid(), fecha: todayStr(), plataforma: aj().plataformas[0] || 'Booster',
      km_inicio: null, km_fin: null, hora_inicio: nowHM(), hora_fin: null, vueltas: 0,
      pedidos: {}, tarifas: {}, personales: [], propinas: 0, peajes: 0, otros_gastos: 0,
      precio_litro: null, rendimiento: null, desgaste_km: null, notas: '', created_at: nowISO(), updated_at: nowISO()
    };
    snapshotParams(j);
    S.jornadas.push(j); S.actualId = j.id; saveJornada(j);
    return j;
  }

  // ───────── Auto en 3D ─────────
  function carHero(big) {
    const a = aj(), odo = odometro();
    const src = S.foto || 'auto.svg';
    const cls = S.foto ? ('photo' + (a.foto_recorte ? ' cutout' : '')) : '';
    const needPerm = typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
    return `<section class="car-hero glass">
      <div class="car-head">
        <div><div class="car-name">${esc(a.auto.nombre)}</div><div class="car-ver">${esc(a.auto.version)} · ${esc(a.auto.color)}</div></div>
        <div class="odo"><div class="k">Odómetro</div><div class="v num">${odo ? fmtN(odo) + ' km' : '—'}</div></div>
      </div>
      <div class="stage ${big ? 'big' : ''}" data-stage>
        <div class="floor"></div>
        <div class="spinner3d idle"><img class="car-img ${cls}" src="${src}" alt="Tu auto" draggable="false"></div>
      </div>
      ${big ? `<div class="stage-tip">${S.gyro ? 'Inclina el teléfono para girarlo' : (needPerm ? 'Arrastra el auto o tócalo para moverlo con el teléfono' : 'Arrastra el auto para girarlo')}</div>` : ''}
    </section>`;
  }
  let tiltX = 0, tiltY = 0;
  function applyTilt(spin, floor, ry, rx) {
    spin.style.transform = `rotateY(${ry}deg) rotateX(${rx}deg)`;
    if (floor) floor.style.transform = `rotateX(70deg) translateX(${-ry * 0.8}px) scaleX(${1 - Math.abs(ry) / 160})`;
  }
  function setupStage(stage) {
    const spin = $('.spinner3d', stage), floor = $('.floor', stage);
    let startX = 0, startY = 0, dragging = false, resumeT;
    if (S.gyro) spin.classList.remove('idle');
    stage.addEventListener('pointerdown', e => {
      dragging = true; startX = e.clientX; startY = e.clientY;
      spin.classList.remove('idle'); spin.style.transition = 'none'; clearTimeout(resumeT);
      stage.setPointerCapture?.(e.pointerId);
    });
    stage.addEventListener('pointermove', e => {
      if (!dragging) return;
      const ry = Math.max(-40, Math.min(40, (e.clientX - startX) * 0.45));
      const rx = Math.max(-10, Math.min(14, -(e.clientY - startY) * 0.15));
      applyTilt(spin, floor, ry, rx);
    });
    const end = e => {
      if (!dragging) return; dragging = false;
      const moved = Math.abs(e.clientX - startX) + Math.abs(e.clientY - startY);
      spin.style.transition = 'transform .9s var(--ease-spring)'; applyTilt(spin, floor, 0, 0);
      if (moved < 6) askGyro();
      if (!S.gyro) resumeT = setTimeout(() => { spin.style.transition = ''; spin.style.transform = ''; if (floor) floor.style.transform = ''; spin.classList.add('idle'); }, 1100);
    };
    stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
  }
  function onOrient(e) {
    if (e.gamma == null) return;
    tiltY = Math.max(-35, Math.min(35, e.gamma * 0.9));
    tiltX = Math.max(-10, Math.min(12, (e.beta - 50) * 0.25));
    $$('[data-stage]').forEach(st => { const sp = $('.spinner3d', st); if (sp.style.transition === 'none') return; sp.classList.remove('idle'); sp.style.transition = 'transform .15s linear'; applyTilt(sp, $('.floor', st), tiltY, tiltX); });
  }
  async function askGyro() {
    if (S.gyro || typeof DeviceOrientationEvent === 'undefined') return;
    try {
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') return;
      }
      S.gyro = true; addEventListener('deviceorientation', onOrient);
      $$('.stage-tip').forEach(t => t.textContent = 'Inclina el teléfono para girarlo');
    } catch { /* sin giroscopio */ }
  }

  // ───────── Vistas ─────────
  const views = {};
  const modeBanner = () => (!CLOUD && !DEMO) ? `<div class="mode-banner glass">${ico('phone')}<span>Modo local: los datos quedan sólo en este teléfono. Conecta Supabase en <b>config.js</b> para guardarlos en la nube.</span></div>` : '';
  function syncLabel() {
    const m = {
      ok: [ico('check'), 'Guardado', 'ok'], saving: [ico('cloud'), 'Guardando…', ''],
      pending: [ico('cloudOff'), 'Sin conexión · se subirá luego', 'pending'], local: [ico('phone'), 'Guardado en el teléfono', 'ok']
    }[S.sync] || ['', '', ''];
    return `<span class="save-state ${m[2]}" id="save-state">${m[0]}${m[1]}</span>`;
  }
  function setSync(s) { S.sync = s; const el = $('#save-state'); if (el) el.outerHTML = syncLabel(); }

  function resultHTML(j) {
    const r = calc(j);
    const faltan = j.km_inicio == null || j.km_fin == null;
    const neg = r.netoReal < 0;
    return `<div class="label">Ganancia real ${r.incluir ? '(bencina + desgaste)' : '(después de bencina)'}</div>
      <div class="big num ${neg ? 'neg' : (r.netoReal > 0 ? 'pos' : '')}">${fmt$(r.netoReal)}${r.h ? `<small>${fmt$(r.porHora)}/h</small>` : ''}</div>
      <div class="kpis">
        <div class="kpi"><div class="k">Pedidos</div><div class="v">${r.pedidos}</div></div>
        <div class="kpi"><div class="k">Km trabajo</div><div class="v">${fmtN(r.kmTrab)}</div></div>
        <div class="kpi"><div class="k">Costo/km</div><div class="v">${fmt$(r.costoKm)}</div></div>
        <div class="kpi"><div class="k">Por pedido</div><div class="v">${r.porPedido != null ? fmt$(r.porPedido) : '—'}</div></div>
        <div class="kpi"><div class="k">Km/pedido</div><div class="v">${r.kmPorPedido != null ? fmtN(r.kmPorPedido, 1) : '—'}</div></div>
        <div class="kpi"><div class="k">Horas</div><div class="v">${r.h ? fmtN(r.h, 1) : '—'}</div></div>
      </div>
      <div class="breakdown">
        <div class="bd-row plus"><span class="k">Pedidos (${r.pedidos})</span><span class="v">${fmt$(r.ingPed)}</span></div>
        ${num(j.propinas) ? `<div class="bd-row plus"><span class="k">Propinas</span><span class="v">${fmt$(num(j.propinas))}</span></div>` : ''}
        <div class="bd-row minus"><span class="k">Bencina · ${fmtN(r.litros, 1)} L de ${fmtN(r.kmTrab)} km</span><span class="v">−${fmt$(r.bencina)}</span></div>
        ${r.otros ? `<div class="bd-row minus"><span class="k">TAG y otros gastos</span><span class="v">−${fmt$(r.otros)}</span></div>` : ''}
        <div class="bd-row"><span class="k">Neto después de bencina</span><span class="v">${fmt$(r.neto)}</span></div>
        ${r.incluir ? `<div class="bd-row minus"><span class="k">Desgaste del auto (${fmt$(r.desgKm)}/km)</span><span class="v">−${fmt$(r.desgaste)}</span></div>` : ''}
        <div class="bd-row total"><span class="k">Ganancia real</span><span class="v">${fmt$(r.netoReal)}</span></div>
      </div>
      ${r.kmPers ? `<div class="warn info">${ico('info')}<span>Tus ${fmtN(r.kmPers)} km personales no se descuentan del trabajo. Te costaron aprox. <b>${fmt$(r.bencinaPers)}</b> en bencina.</span></div>` : ''}
      ${faltan ? `<div class="warn">${ico('alert')}<span>Ingresa el km al salir y al terminar para calcular la bencina.</span></div>` : ''}`;
  }

  views.jornada = () => {
    const j = currentJornada();
    const head = (sub, right = '') => `<div class="large-title"><div><h1>Jornada</h1><div class="sub">${sub}</div></div><div>${right}</div></div>`;
    if (!j) {
      return `<div class="view">${head(fmtDateLong(todayStr()))}${modeBanner()}${carHero(false)}
        <div class="empty glass">${`<div class="e-icon">${ico('route')}</div>`}<h3>¿Sales a repartir?</h3>
        <p>Crea la jornada, anota el km al salir y suma los pedidos de cada vuelta.</p>
        <button class="btn-glass btn-tinted btn-block" data-action="nueva">${ico('plus')}Empezar jornada</button></div></div>`;
    }
    const a = aj(), odo = odometro();
    const comunas = [...new Set([...a.tarifas.map(t => t.comuna), ...Object.keys(j.pedidos || {})])];
    const plat = [...new Set([...a.plataformas, j.plataforma].filter(Boolean))];
    const ultimoFin = sortJ(S.jornadas).filter(x => x.id !== j.id && x.km_fin != null)[0]?.km_fin;
    const intIn = (f, ph = '0') => `<input class="in num" data-f="${f}" data-kind="int" inputmode="numeric" enterkeyhint="done" placeholder="${ph}" value="${j[f] != null && j[f] !== 0 ? fmtN(j[f]) : ''}">`;
    return `<div class="view">
      ${head(fmtDateLong(j.fecha), syncLabel())}
      ${modeBanner()}
      ${carHero(false)}
      <section class="result glass" id="res">${resultHTML(j)}</section>

      <div class="section-title"><h2>Kilometraje</h2></div>
      <div class="list glass">
        <div class="row"><label class="lbl">Fecha</label><input class="in" type="date" data-f="fecha" value="${esc(j.fecha)}"></div>
        ${plat.length > 1 ? `<div class="row"><label class="lbl">App</label><div class="segmented" style="flex:none">${plat.map(p => `<button data-action="plat" data-v="${esc(p)}" class="${p === j.plataforma ? 'on' : ''}">${esc(p)}</button>`).join('')}</div></div>` : ''}
        <div class="row"><label class="lbl">Km al salir</label>${intIn('km_inicio', odo ? fmtN(odo) : '0')}</div>
        ${(j.km_inicio == null && (ultimoFin || odo)) ? `<div class="row-actions"><button class="chip" data-action="usar-odo">Usar ${fmtN(ultimoFin || odo)} km</button></div>` : ''}
        <div class="row"><label class="lbl">Km al terminar</label>${intIn('km_fin', j.km_inicio ? fmtN(j.km_inicio + 1) : '0')}</div>
        <div class="row"><label class="lbl">Hora inicio</label><input class="in" type="time" data-f="hora_inicio" value="${esc(j.hora_inicio || '')}"></div>
        <div class="row"><label class="lbl">Hora término</label><input class="in" type="time" data-f="hora_fin" value="${esc(j.hora_fin || '')}"></div>
        ${!j.hora_fin ? `<div class="row-actions"><button class="chip" data-action="hora-fin">${ico('clock')}Terminé ahora</button></div>` : ''}
      </div>

      <div class="section-title"><h2>Pedidos</h2><span class="hint" id="ped-total">${calc(j).pedidos} entregados</span></div>
      <div class="list glass">
        ${comunas.map(c => { const n = num(j.pedidos?.[c]); return `<div class="row">
          <div class="r-main"><div class="r-title">${esc(c)}</div><div class="price-tag num">${fmt$(tarifaDe(j, c))} c/u</div></div>
          <div class="stepper ${n ? 'on' : ''}"><button data-action="ped" data-c="${esc(c)}" data-d="-1" aria-label="Quitar">${ico('minus')}</button><span class="val">${n}</span><button data-action="ped" data-c="${esc(c)}" data-d="1" aria-label="Agregar">${ico('plus')}</button></div>
        </div>`; }).join('')}
        <div class="row"><div class="r-main"><div class="r-title">Vueltas desde el Jumbo</div><div class="price-tag">Salidas con pedidos (normalmente 2 por vuelta)</div></div>
          <div class="stepper ${j.vueltas ? 'on' : ''}"><button data-action="vuelta" data-d="-1" aria-label="Quitar vuelta">${ico('minus')}</button><span class="val">${num(j.vueltas)}</span><button data-action="vuelta" data-d="1" aria-label="Agregar vuelta">${ico('plus')}</button></div></div>
      </div>

      <div class="section-title"><h2>Viajes personales</h2><span class="hint">No cuentan como trabajo</span></div>
      <div class="list glass">
        ${(j.personales || []).map((p, i) => `<div class="row">
          <input class="in txt" data-p="${i}" data-pf="desc" placeholder="Ej: casa de mi tía" value="${esc(p.desc || '')}" enterkeyhint="done">
          <input class="in num" style="width:72px" data-p="${i}" data-pf="km" inputmode="decimal" placeholder="0" value="${p.km ? fmtN(p.km, 1) : ''}" enterkeyhint="done"><span class="unit">km</span>
          <button class="icon-btn" style="width:34px;height:34px" data-action="del-pers" data-i="${i}" aria-label="Quitar viaje">${ico('trash', 'style="width:16px;height:16px"')}</button>
        </div>`).join('')}
        <div class="row-actions" style="padding-top:12px"><button class="chip" data-action="add-pers">${ico('plus')}Agregar viaje personal</button></div>
      </div>

      <div class="section-title"><h2>Otros ingresos y gastos</h2></div>
      <div class="list glass">
        <div class="row"><label class="lbl">Propinas</label><input class="in num" data-f="propinas" data-kind="int" inputmode="numeric" placeholder="$0" value="${num(j.propinas) ? fmtN(j.propinas) : ''}"></div>
        <div class="row"><label class="lbl">TAG / peajes</label><input class="in num" data-f="peajes" data-kind="int" inputmode="numeric" placeholder="$0" value="${num(j.peajes) ? fmtN(j.peajes) : ''}"></div>
        <div class="row"><label class="lbl">Otros (colación, estac.)</label><input class="in num" data-f="otros_gastos" data-kind="int" inputmode="numeric" placeholder="$0" value="${num(j.otros_gastos) ? fmtN(j.otros_gastos) : ''}"></div>
        <div class="row"><input class="in txt" data-f="notas" placeholder="Notas del día" value="${esc(j.notas || '')}" enterkeyhint="done"></div>
      </div>

      <div class="section-title"><h2>Parámetros de este día</h2></div>
      <div class="list glass">
        <div class="row"><label class="lbl">Bencina ${esc(a.combustible)} $/litro</label><input class="in num" data-f="precio_litro" data-kind="dec" inputmode="decimal" value="${j.precio_litro ? fmtN(j.precio_litro, 1) : ''}" placeholder="${fmtN(a.precio_litro)}"></div>
        <div class="row"><label class="lbl">Rendimiento km/l</label><input class="in num" data-f="rendimiento" data-kind="dec" inputmode="decimal" value="${j.rendimiento ? fmtN(j.rendimiento, 1) : ''}" placeholder="${fmtN(a.rendimiento, 1)}"></div>
        <div class="row"><label class="lbl">Desgaste $/km</label><input class="in num" data-f="desgaste_km" data-kind="dec" inputmode="decimal" value="${j.desgaste_km != null ? fmtN(j.desgaste_km, 1) : ''}" placeholder="${fmtN(a.desgaste_km)}"></div>
        <div class="row-actions" style="padding-top:12px"><button class="chip" data-action="resnap">${ico('refresh')}Usar valores de Ajustes</button></div>
      </div>
      <p class="foot-note">Se copian de Ajustes al crear la jornada, para que cambiar el precio después no altere días pasados.</p>

      <div style="display:grid;gap:10px;margin-top:18px">
        <button class="btn-glass btn-block" data-action="carga-nueva">${ico('fuel')}Registrar carga de bencina</button>
        <button class="btn-glass btn-tinted btn-block" data-action="nueva">${ico('plus')}Nueva jornada</button>
        <button class="btn-plain danger" data-action="del-jornada">Eliminar esta jornada</button>
      </div>
    </div>`;
  };

  views.historial = () => {
    const desde = periodoRango(S.periodo);
    const list = sortJ(S.jornadas).filter(j => !desde || toDate(j.fecha) >= desde);
    const tot = { neto: 0, real: 0, ing: 0, benc: 0, desg: 0, otros: 0, ped: 0, km: 0, h: 0, realH: 0 };
    const rs = list.map(j => { const r = calc(j); tot.neto += r.neto; tot.real += r.netoReal; tot.ing += r.ingresos; tot.benc += r.bencina; tot.desg += r.desgaste; tot.otros += r.otros; tot.ped += r.pedidos; tot.km += r.kmTrab; if (r.h) { tot.h += r.h; tot.realH += r.netoReal; } return r; });
    const chart = list.slice(0, 10).reverse(); const rsChart = chart.map(calc);
    const max = Math.max(1, ...rsChart.map(r => Math.abs(r.netoReal)));
    const seg = [['semana', 'Semana'], ['mes', 'Mes'], ['anio', 'Año'], ['todo', 'Todo']];
    return `<div class="view">
      <div class="large-title"><div><h1>Historial</h1><div class="sub">${list.length} jornada${list.length === 1 ? '' : 's'}</div></div></div>
      <div class="segmented" style="margin-bottom:12px">${seg.map(([k, t]) => `<button data-action="periodo" data-v="${k}" class="${S.periodo === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <section class="result glass">
        <div class="label">Ganancia real del período</div>
        <div class="big num ${tot.real < 0 ? 'neg' : tot.real > 0 ? 'pos' : ''}">${fmt$(tot.real)}${tot.h ? `<small>${fmt$(tot.realH / tot.h)}/h</small>` : ''}</div>
        <div class="kpis">
          <div class="kpi"><div class="k">Pedidos</div><div class="v">${tot.ped}</div></div>
          <div class="kpi"><div class="k">Km trabajo</div><div class="v">${fmtN(tot.km)}</div></div>
          <div class="kpi"><div class="k">Por pedido</div><div class="v">${tot.ped ? fmt$(tot.real / tot.ped) : '—'}</div></div>
        </div>
        <div class="breakdown">
          <div class="bd-row plus"><span class="k">Ingresos</span><span class="v">${fmt$(tot.ing)}</span></div>
          <div class="bd-row minus"><span class="k">Bencina</span><span class="v">−${fmt$(tot.benc)}</span></div>
          ${tot.otros ? `<div class="bd-row minus"><span class="k">TAG y otros</span><span class="v">−${fmt$(tot.otros)}</span></div>` : ''}
          ${aj().incluir_desgaste !== false ? `<div class="bd-row minus"><span class="k">Desgaste</span><span class="v">−${fmt$(tot.desg)}</span></div>` : ''}
          <div class="bd-row total"><span class="k">Ganancia real</span><span class="v">${fmt$(tot.real)}</span></div>
        </div>
        ${chart.length > 1 ? `<div class="bars">${chart.map((j, i) => { const r = rsChart[i]; return `<div class="bar"><div class="b ${r.netoReal < 0 ? 'neg' : ''}" style="height:${Math.max(3, Math.abs(r.netoReal) / max * 92)}%"></div><div class="t">${toDate(j.fecha).getDate()}</div></div>`; }).join('')}</div>` : ''}
      </section>
      ${list.length ? `<div class="list glass">${list.map((j, i) => { const r = rs[i]; return `<div class="row clickable" data-action="abrir" data-id="${j.id}" role="button" tabindex="0">
        <div class="r-main"><div class="r-title">${esc(fmtDate(j.fecha))}${j.plataforma ? ` · ${esc(j.plataforma)}` : ''}</div><div class="r-sub num">${r.pedidos} pedidos · ${fmtN(r.kmTrab)} km${r.h ? ` · ${fmtN(r.h, 1)} h` : ''}</div></div>
        <div class="r-end"><div class="r-amount num ${r.netoReal < 0 ? 'neg' : 'pos'}">${fmt$(r.netoReal)}</div><div class="r-sub num">bencina ${fmt$(r.bencina)}</div></div>
        <span class="chev">${ico('chev')}</span></div>`; }).join('')}</div>`
        : `<div class="empty glass"><div class="e-icon">${ico('clock')}</div><h3>Sin jornadas en este período</h3><p>Cuando registres jornadas aparecerán aquí con su ganancia real.</p></div>`}
      ${S.jornadas.length ? `<button class="btn-glass btn-block" style="margin-top:6px" data-action="csv">${ico('download')}Exportar a Excel (CSV)</button>` : ''}
    </div>`;
  };

  views.auto = () => {
    const a = aj(), med = rendimientoMedido(), odo = odometro();
    const cargas = S.cargas.slice().sort((x, y) => (y.fecha || '').localeCompare(x.fecha || '') || num(y.odometro) - num(x.odometro));
    const costoKm = num(a.precio_litro) / (num(a.rendimiento) || 1);
    return `<div class="view">
      <div class="large-title"><div><h1>Mi auto</h1><div class="sub">${odo ? fmtN(odo) + ' km' : 'Sin kilometraje aún'}</div></div></div>
      ${carHero(true)}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:-2px 2px 4px">
        <label class="chip" style="position:relative;overflow:hidden">${ico('camera')}${S.foto ? 'Cambiar foto' : 'Poner foto de mi auto'}<input type="file" accept="image/*" data-action-change="foto" style="position:absolute;inset:0;opacity:0"></label>
        ${S.foto ? `<button class="chip" data-action="quitar-foto">Quitar foto</button>` : ''}
      </div>
      <p class="foot-note">Tip: en la app Fotos mantén presionado el auto para recortarlo (sin fondo) y guárdalo como imagen; así queda flotando en 3D.</p>

      <div class="section-title"><h2>Rendimiento</h2></div>
      <section class="result glass">
        <div class="label">Costo por km hoy</div>
        <div class="big num">${fmt$(costoKm + (a.incluir_desgaste !== false ? num(a.desgaste_km) : 0))}</div>
        <div class="foot-note" style="margin:2px 0 0">Bencina ${fmt$(costoKm)}${a.incluir_desgaste !== false ? ` + desgaste ${fmt$(num(a.desgaste_km))}` : ''} por cada km</div>
        <div class="kpis">
          <div class="kpi"><div class="k">Usando</div><div class="v">${fmtN(a.rendimiento, 1)} km/l</div></div>
          <div class="kpi"><div class="k">Medido</div><div class="v">${med ? fmtN(med.kmpl, 1) + ' km/l' : '—'}</div></div>
          <div class="kpi"><div class="k">Bencina ${esc(a.combustible)}</div><div class="v">${fmt$(a.precio_litro)}</div></div>
        </div>
        ${med ? `<div class="warn info">${ico('gauge')}<span>Medido con ${med.n} tramo${med.n > 1 ? 's' : ''} entre estanques llenos (${fmtN(med.km)} km, ${fmtN(med.lt, 1)} L).</span></div>
          ${Math.abs(med.kmpl - num(a.rendimiento)) > 0.05 ? `<button class="btn-glass btn-tinted btn-block" style="margin-top:12px" data-action="usar-medido" data-v="${med.kmpl.toFixed(2)}">Usar ${fmtN(med.kmpl, 1)} km/l</button>` : ''}`
        : `<div class="warn">${ico('info')}<span>Para medir el rendimiento real: llena el estanque y registra la carga con el odómetro y "estanque lleno". La próxima vez que lo llenes, la app calcula tus km/l reales.</span></div>`}
      </section>

      <div class="section-title"><h2>Cargas de bencina</h2><button class="btn-plain" data-action="carga-nueva">Agregar</button></div>
      ${cargas.length ? `<div class="list glass">${cargas.map(c => `<div class="row clickable with-icon" data-action="carga-edit" data-id="${c.id}" role="button" tabindex="0">
          <span class="r-ico" style="background:var(--orange)">${ico('fuel')}</span>
          <div class="r-main"><div class="r-title">${esc(fmtDate(c.fecha))}${c.tanque_lleno ? ' · lleno' : ''}</div><div class="r-sub num">${c.odometro ? fmtN(c.odometro) + ' km · ' : ''}${fmtN(litrosDe(c), 1)} L${c.precio_litro ? ' a ' + fmt$(c.precio_litro) : ''}</div></div>
          <div class="r-end"><div class="r-amount num">${fmt$(c.monto)}</div></div><span class="chev">${ico('chev')}</span></div>`).join('')}</div>`
        : `<div class="empty glass"><div class="e-icon">${ico('fuel')}</div><h3>Sin cargas registradas</h3><p>Anota cada vez que echas bencina: actualiza el precio por litro y mide cuánto rinde tu auto.</p><button class="btn-glass btn-tinted btn-block" data-action="carga-nueva">Registrar carga</button></div>`}
      <p class="foot-note">Lo que echas al estanque no es el gasto del día: el gasto es lo que consumiste en los km recorridos. La app lo calcula así.</p>
    </div>`;
  };

  views.ajustes = () => {
    const a = aj();
    const tema = [['system', 'Sistema'], ['light', 'Claro'], ['dark', 'Oscuro']];
    return `<div class="view">
      <div class="large-title"><div><h1>Ajustes</h1><div class="sub">Valores para las jornadas nuevas</div></div></div>

      <div class="section-title"><h2>Bencina</h2></div>
      <div class="list glass">
        <div class="row"><label class="lbl">Octanaje</label><div class="segmented" style="flex:none">${['93', '95', '97'].map(o => `<button data-action="octano" data-v="${o}" class="${a.combustible === o ? 'on' : ''}">${o}</button>`).join('')}</div></div>
        <div class="row"><label class="lbl">Precio por litro</label><input class="in num" data-s="precio_litro" data-kind="dec" inputmode="decimal" value="${fmtN(a.precio_litro, 1)}"></div>
        <div class="row"><label class="lbl">Rendimiento ciudad</label><input class="in num" data-s="rendimiento" data-kind="dec" inputmode="decimal" value="${fmtN(a.rendimiento, 1)}"><span class="unit">km/l</span></div>
      </div>
      <p class="foot-note">El precio se actualiza solo cuando registras una carga. Para el rendimiento parte con 9,5 km/l (el Jolion 1.5T automático homologa 10,2 en ciudad; con paradas y tráfico rinde menos) y reemplázalo por el medido en la pestaña Auto.</p>

      <div class="section-title"><h2>Desgaste del auto</h2></div>
      <div class="list glass">
        <div class="row"><label class="lbl">Costo por km</label><input class="in num" data-s="desgaste_km" data-kind="dec" inputmode="decimal" value="${fmtN(a.desgaste_km, 1)}"><span class="unit">$/km</span></div>
        <div class="row"><label class="lbl">Descontar en la ganancia real</label><label class="switch"><input type="checkbox" data-s="incluir_desgaste" ${a.incluir_desgaste !== false ? 'checked' : ''} aria-label="Descontar desgaste"><span class="track"></span><span class="thumb"></span></label></div>
      </div>
      <p class="foot-note">Mantenciones, neumáticos y frenos que gastas por cada km. $25/km es un estimado: si tu mantención cuesta $200.000 cada 10.000 km son $20/km, más unos $5–7/km de neumáticos.</p>

      <div class="section-title"><h2>Tarifas por comuna</h2></div>
      <div class="list glass">
        ${a.tarifas.map((t, i) => `<div class="row">
          <input class="in txt" data-t="${i}" data-tf="comuna" value="${esc(t.comuna)}" enterkeyhint="done">
          <span class="unit" style="margin:0">$</span><input class="in num" style="width:84px" data-t="${i}" data-tf="valor" inputmode="numeric" value="${fmtN(t.valor)}" enterkeyhint="done">
          <button class="icon-btn" style="width:34px;height:34px" data-action="del-tarifa" data-i="${i}" aria-label="Quitar comuna">${ico('trash', 'style="width:16px;height:16px"')}</button>
        </div>`).join('')}
        <div class="row-actions" style="padding-top:12px"><button class="chip" data-action="add-tarifa">${ico('plus')}Agregar comuna</button></div>
      </div>

      <div class="section-title"><h2>Auto y apps</h2></div>
      <div class="list glass">
        <div class="row"><label class="lbl">Modelo</label><input class="in wide" data-s="auto.nombre" value="${esc(a.auto.nombre)}"></div>
        <div class="row"><label class="lbl">Versión</label><input class="in wide" data-s="auto.version" value="${esc(a.auto.version)}"></div>
        <div class="row"><label class="lbl">Color</label><input class="in wide" data-s="auto.color" value="${esc(a.auto.color)}"></div>
        <div class="row"><label class="lbl">Apps de reparto</label><input class="in wide" data-s="plataformas" value="${esc(a.plataformas.join(', '))}" placeholder="Booster, Boosmap"></div>
      </div>
      <p class="foot-note">Apps separadas por coma. Si pones más de una, la jornada te deja elegir cuál.</p>

      <div class="section-title"><h2>Apariencia</h2></div>
      <div class="segmented">${tema.map(([k, t]) => `<button data-action="tema" data-v="${k}" class="${a.tema === k ? 'on' : ''}">${t}</button>`).join('')}</div>

      <div class="section-title"><h2>Cuenta y datos</h2></div>
      <div class="list glass">
        ${CLOUD ? `<div class="row with-icon"><span class="r-ico" style="background:var(--blue)">${ico('cloud')}</span><div class="r-main"><div class="r-title">${esc(S.user?.email || '')}</div><div class="r-sub">${outbox.length ? outbox.length + ' cambio(s) por subir' : 'Todo sincronizado con Supabase'}</div></div></div>
          <div class="row clickable with-icon" data-action="sync" role="button"><span class="r-ico" style="background:var(--green)">${ico('refresh')}</span><div class="r-main"><div class="r-title">Sincronizar ahora</div></div></div>
          <div class="row clickable with-icon" data-action="logout" role="button"><span class="r-ico" style="background:var(--red)">${ico('logout')}</span><div class="r-main"><div class="r-title">Cerrar sesión</div></div></div>`
        : `<div class="row with-icon"><span class="r-ico" style="background:var(--orange)">${ico('phone')}</span><div class="r-main"><div class="r-title">Modo local</div><div class="r-sub">Datos sólo en este teléfono. Configura Supabase en config.js.</div></div></div>`}
        <div class="row clickable with-icon" data-action="csv" role="button"><span class="r-ico" style="background:var(--indigo)">${ico('download')}</span><div class="r-main"><div class="r-title">Exportar jornadas (CSV)</div></div></div>
      </div>
      <p class="foot-note" style="text-align:center;margin-top:16px">Ruta Neta ${VERSION}</p>
    </div>`;
  };

  views.login = () => `<div class="view auth">
    <img class="logo-big" src="icon-192.png" alt="">
    <h1>Ruta Neta</h1><p class="sub">Lo que de verdad te queda de cada viaje</p>
    <div class="list glass">
      <div class="row"><input class="in txt" id="email" type="email" autocomplete="username" inputmode="email" placeholder="Correo" autocapitalize="off"></div>
      <div class="row"><input class="in txt" id="pass" type="password" autocomplete="current-password" placeholder="Contraseña (mín. 6)"></div>
    </div>
    <button class="btn-glass btn-tinted btn-block" data-action="login">Entrar</button>
    <div style="text-align:center;margin-top:10px"><button class="btn-plain" data-action="signup">Crear cuenta</button></div>
    <div class="err" id="auth-err"></div>
  </div>`;

  // ───────── Render ─────────
  const main = $('#main'), tabbar = $('#tabbar');
  function render(still) {
    applyTheme();
    const v = (CLOUD && !S.user && !DEMO) ? 'login' : S.tab;
    const top = main.scrollTop;
    main.innerHTML = views[v]();
    if (still) { const vw = $('.view', main); vw && vw.classList.add('still'); main.scrollTop = top; } else main.scrollTop = 0;
    tabbar.hidden = v === 'login';
    $$('.tab', tabbar).forEach(t => { const on = t.dataset.tab === S.tab; t.classList.toggle('on', on); t.setAttribute('aria-selected', on); });
    moveIndicator();
    $$('[data-stage]').forEach(setupStage);
  }
  function moveIndicator() {
    const on = $('.tab.on'), ind = $('.tab-indicator');
    if (on && ind) { ind.style.width = on.offsetWidth + 'px'; ind.style.transform = `translateX(${on.offsetLeft - 4}px)`; }
  }
  addEventListener('resize', moveIndicator);
  function refreshResult(j) {
    const res = $('#res'); if (res) res.innerHTML = resultHTML(j);
    const pt = $('#ped-total'); if (pt) pt.textContent = calc(j).pedidos + ' entregados';
  }

  // ───────── Toast y sheets ─────────
  let toastT;
  function toast(msg, undo) {
    $('.toast')?.remove(); clearTimeout(toastT);
    const t = document.createElement('div'); t.className = 'toast glass';
    t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button class="undo">Deshacer</button>' : ''}`;
    document.body.appendChild(t);
    if (undo) $('.undo', t).onclick = () => { undo(); t.remove(); };
    toastT = setTimeout(() => t.remove(), undo ? 5000 : 3500);
  }
  function openSheet(title, body, { onSave, saveLabel = 'Guardar', onOpen } = {}) {
    const sc = document.createElement('div'); sc.className = 'scrim';
    sc.innerHTML = `<div class="sheet glass" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="sheet-head"><button class="btn-plain" data-x>Cancelar</button><h3>${esc(title)}</h3><button class="btn-plain right" data-ok>${esc(saveLabel)}</button></div>
      <div class="sheet-body">${body}</div></div>`;
    const close = () => { sc.classList.add('closing'); setTimeout(() => sc.remove(), 230); };
    sc.addEventListener('click', e => { if (e.target === sc || e.target.closest('[data-x]')) close(); });
    $('[data-ok]', sc).onclick = () => { if (onSave && onSave(sc) === false) return; close(); };
    document.body.appendChild(sc); onOpen && onOpen(sc);
    return { el: sc, close };
  }

  function cargaSheet(c) {
    const isNew = !c;
    c = c ? clone(c) : { id: uuid(), fecha: todayStr(), odometro: odometro() || null, monto: null, precio_litro: num(aj().precio_litro), litros: null, tanque_lleno: false, notas: '', created_at: nowISO() };
    const v = (x, d = 0) => x != null && x !== '' ? fmtN(x, d) : '';
    const body = `<div class="list">
        <div class="row"><label class="lbl">Fecha</label><input class="in" type="date" id="c-fecha" value="${esc(c.fecha)}"></div>
        <div class="row"><label class="lbl">Odómetro</label><input class="in num" id="c-odo" inputmode="numeric" value="${v(c.odometro)}" placeholder="km"></div>
        <div class="row"><label class="lbl">Monto pagado</label><input class="in num" id="c-monto" inputmode="numeric" value="${v(c.monto)}" placeholder="$0"></div>
        <div class="row"><label class="lbl">Precio por litro</label><input class="in num" id="c-precio" inputmode="decimal" value="${v(c.precio_litro, 1)}" placeholder="$0"></div>
        <div class="row"><label class="lbl">Litros</label><input class="in num" id="c-litros" inputmode="decimal" value="${v(c.litros, 2)}" placeholder="auto"></div>
        <div class="row"><label class="lbl">Estanque lleno</label><label class="switch"><input type="checkbox" id="c-lleno" ${c.tanque_lleno ? 'checked' : ''} aria-label="Estanque lleno"><span class="track"></span><span class="thumb"></span></label></div>
        <div class="row"><input class="in txt" id="c-notas" placeholder="Notas (ej: Copec Grecia)" value="${esc(c.notas || '')}"></div>
      </div>
      <p class="foot-note">Marca "estanque lleno" sólo si llenaste hasta que la pistola se cortó: así la app mide tus km/l reales.</p>
      ${isNew ? '' : '<button class="btn-plain danger" style="display:block;margin:14px auto 0" data-del>Eliminar carga</button>'}`;
    openSheet(isNew ? 'Nueva carga' : 'Editar carga', body, {
      onOpen(sc) {
        let manual = !!c.litros;
        const lit = $('#c-litros', sc), mon = $('#c-monto', sc), pre = $('#c-precio', sc);
        const auto = () => { if (manual) return; const m = parseInt0(mon.value), p = parseDec(pre.value); lit.value = m && p ? fmtN(m / p, 1) : ''; };
        mon.addEventListener('input', auto); pre.addEventListener('input', auto);
        lit.addEventListener('input', () => { manual = lit.value.trim() !== ''; });
        const del = $('[data-del]', sc);
        if (del) del.onclick = () => {
          const i = S.cargas.findIndex(x => x.id === c.id); if (i < 0) return;
          const old = S.cargas.splice(i, 1)[0]; removeRow('cargas', old.id);
          sc.classList.add('closing'); setTimeout(() => sc.remove(), 230); render(true);
          toast('Carga eliminada', () => { S.cargas.push(old); saveCarga(old); render(true); });
        };
      },
      onSave(sc) {
        c.fecha = $('#c-fecha', sc).value || todayStr();
        c.odometro = parseInt0($('#c-odo', sc).value);
        c.monto = parseInt0($('#c-monto', sc).value) || 0;
        c.precio_litro = parseDec($('#c-precio', sc).value);
        const l = parseDec($('#c-litros', sc).value);
        c.litros = l || (c.monto && c.precio_litro ? +(c.monto / c.precio_litro).toFixed(2) : null);
        c.tanque_lleno = $('#c-lleno', sc).checked;
        c.notas = $('#c-notas', sc).value.trim();
        if (!c.monto) { toast('Ingresa el monto pagado'); return false; }
        const i = S.cargas.findIndex(x => x.id === c.id);
        if (i >= 0) S.cargas[i] = c; else S.cargas.push(c);
        saveCarga(c);
        const ultima = S.cargas.slice().sort((x, y) => (y.fecha || '').localeCompare(x.fecha || ''))[0];
        if (ultima && ultima.id === c.id && c.precio_litro && c.precio_litro !== num(aj().precio_litro)) {
          aj().precio_litro = c.precio_litro; saveAjustes(false);
          toast(`Precio de la bencina actualizado a ${fmt$(c.precio_litro)}/L`);
        } else toast('Carga guardada');
        render(true);
      }
    });
  }

  // ───────── Foto del auto ─────────
  async function cargarFoto(file) {
    if (!file) return;
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ko; im.src = url; });
      const max = 1000, k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
      let alpha = false;
      const data = cx.getImageData(0, 0, w, h).data;
      for (let i = 3; i < data.length; i += 4 * 97) if (data[i] < 245) { alpha = true; break; }
      let out;
      if (alpha) { out = cv.toDataURL('image/webp', .85); if (!out.startsWith('data:image/webp')) out = cv.toDataURL('image/png'); }
      else out = cv.toDataURL('image/jpeg', .82);
      S.foto = out; aj().foto_recorte = alpha;
      saveAjustes(true); render(true);
      toast(alpha ? 'Foto recortada lista en 3D' : 'Foto guardada');
    } catch { toast('No se pudo leer la imagen'); }
  }

  // ───────── CSV ─────────
  function exportCSV() {
    const head = ['Fecha', 'App', 'Km inicio', 'Km fin', 'Km personales', 'Km trabajo', 'Hora inicio', 'Hora fin', 'Horas', 'Vueltas', 'Pedidos', 'Ingresos pedidos', 'Propinas', 'Bencina', 'TAG y otros', 'Neto', 'Desgaste', 'Ganancia real', 'Notas'];
    const rows = sortJ(S.jornadas).reverse().map(j => { const r = calc(j); return [j.fecha, j.plataforma, j.km_inicio ?? '', j.km_fin ?? '', r.kmPers, r.kmTrab, j.hora_inicio || '', j.hora_fin || '', r.h ? r.h.toFixed(2).replace('.', ',') : '', j.vueltas || 0, r.pedidos, Math.round(r.ingPed), num(j.propinas), Math.round(r.bencina), r.otros, Math.round(r.neto), Math.round(r.desgaste), Math.round(r.netoReal), j.notas || '']; });
    const csv = '﻿' + [head, ...rows].map(r => r.map(x => { const s = String(x); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `ruta-neta-${todayStr()}.csv`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ───────── Tema ─────────
  const mq = matchMedia('(prefers-color-scheme: dark)');
  function applyTheme() {
    const t = aj().tema === 'system' ? (mq.matches ? 'dark' : 'light') : aj().tema;
    document.documentElement.dataset.theme = t;
  }
  mq.addEventListener?.('change', applyTheme);

  // ───────── Acciones ─────────
  const actions = {
    nueva() { nuevaJornada(); render(); toast('Jornada creada: anota el km al salir'); },
    abrir(el) { S.actualId = el.dataset.id; S.tab = 'jornada'; render(); },
    ped(el) {
      const j = currentJornada(); if (!j) return;
      const c = el.dataset.c, d = +el.dataset.d;
      j.pedidos = j.pedidos || {}; const n = Math.max(0, num(j.pedidos[c]) + d);
      if (n) j.pedidos[c] = n; else delete j.pedidos[c];
      if (n && (!j.tarifas || j.tarifas[c] == null)) { j.tarifas = j.tarifas || {}; j.tarifas[c] = tarifaDe(j, c); }
      const st = el.closest('.stepper'); $('.val', st).textContent = n; st.classList.toggle('on', n > 0);
      navigator.vibrate?.(8);
      refreshResult(j); saveJornadaSoon(j);
    },
    vuelta(el) {
      const j = currentJornada(); if (!j) return;
      j.vueltas = Math.max(0, num(j.vueltas) + +el.dataset.d);
      const st = el.closest('.stepper'); $('.val', st).textContent = j.vueltas; st.classList.toggle('on', j.vueltas > 0);
      saveJornadaSoon(j);
    },
    plat(el) { const j = currentJornada(); j.plataforma = el.dataset.v; saveJornada(j); render(true); },
    'usar-odo'() { const j = currentJornada(); const last = sortJ(S.jornadas).filter(x => x.id !== j.id && x.km_fin != null)[0]?.km_fin; j.km_inicio = last || odometro(); saveJornada(j); render(true); },
    'hora-fin'() { const j = currentJornada(); j.hora_fin = nowHM(); saveJornada(j); render(true); },
    'add-pers'() { const j = currentJornada(); j.personales = j.personales || []; j.personales.push({ desc: '', km: null }); saveJornada(j); render(true); const ins = $$('[data-pf="desc"]'); ins[ins.length - 1]?.focus(); },
    'del-pers'(el) { const j = currentJornada(); j.personales.splice(+el.dataset.i, 1); saveJornada(j); render(true); },
    resnap() { const j = currentJornada(); snapshotParams(j); saveJornada(j); render(true); toast('Parámetros actualizados desde Ajustes'); },
    'del-jornada'() {
      const j = currentJornada(); if (!j) return;
      const i = S.jornadas.findIndex(x => x.id === j.id); const old = S.jornadas.splice(i, 1)[0];
      removeRow('jornadas', old.id); S.actualId = null; render();
      toast('Jornada eliminada', () => { S.jornadas.push(old); S.actualId = old.id; saveJornada(old); render(); });
    },
    'carga-nueva'() { cargaSheet(null); },
    'carga-edit'(el) { cargaSheet(S.cargas.find(c => c.id === el.dataset.id)); },
    'usar-medido'(el) { aj().rendimiento = +(+el.dataset.v).toFixed(1); saveAjustes(false); render(true); toast(`Rendimiento: ${fmtN(aj().rendimiento, 1)} km/l para las jornadas nuevas`); },
    'quitar-foto'() { S.foto = null; aj().foto_recorte = false; saveAjustes(true); render(true); },
    periodo(el) { S.periodo = el.dataset.v; render(true); },
    octano(el) { aj().combustible = el.dataset.v; saveAjustes(false); render(true); },
    tema(el) { aj().tema = el.dataset.v; applyTheme(); saveAjustes(false); render(true); },
    'add-tarifa'() { aj().tarifas.push({ comuna: 'Nueva comuna', valor: 4000 }); saveAjustes(false); render(true); const ins = $$('[data-tf="comuna"]'); const last = ins[ins.length - 1]; last?.focus(); last?.select(); },
    'del-tarifa'(el) { const t = aj().tarifas.splice(+el.dataset.i, 1)[0]; saveAjustes(false); render(true); toast(`${t.comuna} quitada`, () => { aj().tarifas.splice(+el.dataset.i, 0, t); saveAjustes(false); render(true); }); },
    csv: exportCSV,
    sync() { flush().then(() => { render(true); toast(outbox.length ? 'Aún sin conexión' : 'Sincronizado'); }); },
    async logout() { await sb.auth.signOut(); S.user = null; S.jornadas = []; S.cargas = []; S.actualId = null; render(); },
    login() { auth(false); },
    signup() { auth(true); }
  };
  async function auth(signup) {
    const email = $('#email').value.trim(), password = $('#pass').value, err = $('#auth-err');
    if (!email || password.length < 6) { err.textContent = 'Ingresa tu correo y una contraseña de al menos 6 caracteres.'; return; }
    err.textContent = signup ? 'Creando cuenta…' : 'Entrando…';
    const r = signup ? await sb.auth.signUp({ email, password }) : await sb.auth.signInWithPassword({ email, password });
    if (r.error) { err.textContent = traducirError(r.error.message); return; }
    if (signup && !r.data.session) { err.textContent = 'Cuenta creada. Revisa tu correo para confirmarla y luego entra.'; return; }
    err.textContent = '';
  }
  const traducirError = m => /invalid login/i.test(m) ? 'Correo o contraseña incorrectos.' : /already registered/i.test(m) ? 'Ese correo ya tiene cuenta: usa Entrar.' : /not confirmed/i.test(m) ? 'Confirma tu correo (revisa la bandeja) y vuelve a entrar.' : /signups not allowed/i.test(m) ? 'El registro está cerrado en este proyecto.' : m;

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]');
    if (t) { if (S.tab !== t.dataset.tab) { S.tab = t.dataset.tab; render(); } else main.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const a = e.target.closest('[data-action]');
    if (a && actions[a.dataset.action]) actions[a.dataset.action](a, e);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('#pass')) actions.login();
    else if (e.key === 'Enter' && e.target.matches('input.in')) e.target.blur();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.row.clickable')) { e.preventDefault(); e.target.click(); }
    if (e.key === 'Escape') $('.scrim [data-x]')?.click();
  });
  document.addEventListener('change', e => {
    if (e.target.matches('[data-action-change="foto"]')) cargarFoto(e.target.files[0]);
    const s = e.target.dataset.s;
    if (s === 'incluir_desgaste') { aj().incluir_desgaste = e.target.checked; saveAjustes(false); }
    if (e.target.matches('input[type=date][data-f], input[type=time][data-f]')) render(true);
  });
  // edición en vivo sin perder el foco
  document.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.f) {
      const j = currentJornada(); if (!j) return;
      const f = el.dataset.f, k = el.dataset.kind;
      j[f] = k === 'int' ? parseInt0(el.value) : k === 'dec' ? parseDec(el.value) : (el.value || (f.startsWith('hora') ? null : ''));
      if (f === 'fecha' && !el.value) j.fecha = todayStr();
      if (['propinas', 'peajes', 'otros_gastos'].includes(f)) j[f] = j[f] || 0;
      refreshResult(j); saveJornadaSoon(j);
    } else if (el.dataset.p != null) {
      const j = currentJornada(); const p = j.personales[+el.dataset.p];
      p[el.dataset.pf] = el.dataset.pf === 'km' ? parseDec(el.value) : el.value;
      refreshResult(j); saveJornadaSoon(j);
    } else if (el.dataset.s && el.dataset.s !== 'incluir_desgaste') {
      const s = el.dataset.s, a = aj();
      if (s.startsWith('auto.')) a.auto[s.slice(5)] = el.value;
      else if (s === 'plataformas') a.plataformas = el.value.split(',').map(x => x.trim()).filter(Boolean);
      else { const v = parseDec(el.value); if (v != null && v > 0) a[s] = v; }
      saveAjustesSoon();
    } else if (el.dataset.t != null) {
      const t = aj().tarifas[+el.dataset.t]; if (!t) return;
      if (el.dataset.tf === 'valor') t.valor = parseInt0(el.value) || 0; else t.comuna = el.value.trim() || t.comuna;
      saveAjustesSoon();
    }
  });
  // formatea miles al salir del campo y selecciona todo al entrar
  document.addEventListener('focusout', e => {
    const el = e.target;
    if (el.matches('[data-kind="int"], [data-tf="valor"]')) { const n = parseInt0(el.value); el.value = n ? fmtN(n) : ''; }
    if (el.matches('[data-kind="dec"], [data-pf="km"]')) { const n = parseDec(el.value); el.value = n ? fmtN(n, 1) : ''; }
  });
  document.addEventListener('focusin', e => { if (e.target.matches('input.num')) requestAnimationFrame(() => { try { e.target.select(); } catch { } }); });

  // ───────── Sin zoom (pellizco ni doble toque) ─────────
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive: false }));
  document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  let lastTouch = 0;
  document.addEventListener('touchend', e => { const n = Date.now(); if (n - lastTouch < 300 && !e.target.closest('input, textarea, button, [data-action], label')) e.preventDefault(); lastTouch = n; }, { passive: false });

  // ───────── Arranque ─────────
  function seedDemo() {
    const j = { id: uuid(), fecha: todayStr(), plataforma: 'Booster', km_inicio: 17231, km_fin: 17330, hora_inicio: '10:00', hora_fin: '17:30', vueltas: 3, pedidos: { 'Peñalolén': 2, 'La Florida': 1, 'Ñuñoa': 2, 'Las Condes': 1 }, tarifas: {}, personales: [{ desc: 'Casa tía (Stgo Centro) y vuelta', km: 31 }], propinas: 0, peajes: 0, otros_gastos: 0, notas: '', created_at: nowISO(), updated_at: nowISO() };
    snapshotParams(j); S.jornadas = [j];
    S.cargas = [{ id: uuid(), fecha: todayStr(), odometro: 17330, monto: 20000, precio_litro: 1540, litros: 12.99, tanque_lleno: false, notas: '', created_at: nowISO() }];
    const m = location.hash.match(/tab=(\w+)/); if (m) S.tab = m[1];
  }
  async function init() {
    if (DEMO) { seedDemo(); applyTheme(); render(); return; }
    if (!CLOUD) { loadCache(); applyTheme(); S.sync = 'local'; render(); return; }
    const { data } = await sb.auth.getSession();
    S.user = data.session?.user || null;
    applyTheme();
    if (S.user) await loadCloud(); else render();
    sb.auth.onAuthStateChange((ev, session) => {
      const u = session?.user || null;
      if (ev === 'SIGNED_IN' && u && (!S.user || S.user.id !== u.id)) { S.user = u; loadCloud().then(applyTheme); }
      if (ev === 'SIGNED_OUT') { S.user = null; render(); }
    });
  }
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol) && !DEMO) navigator.serviceWorker.register('sw.js').catch(() => { });
  init();
})();
