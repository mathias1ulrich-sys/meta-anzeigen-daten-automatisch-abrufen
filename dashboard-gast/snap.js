// Fester Stand für Eingeladene: liest die zuletzt gespeicherten Antworten aus der Artefakt-Datenbank
// und spielt sie durch dieselben Lader, Berechnungen und Zeichnungen wie das Live-Dashboard.
(() => {
  const loaders = {}, calcs = {}, draws = {}, results = {}, mounted = new Map();
  const SNAP = { params: {}, data: {}, meta: null };
  window.dash = {
    colors: [], params: () => SNAP.params, setParams() {}, resetParams() {}, setLink() {}, onData() {},
    loader: (id, o) => { loaders[id] = o.fn; },
    calc: (id, o) => { calcs[id] = o; },
    draw: (name, f) => { draws[name] = f; },
    data: (id) => {
      if (results[id]) return results[id];
      let r;
      try {
        if (calcs[id]) {
          const ins = calcs[id].inputs.map((i) => dash.data(i));
          r = ins.some((x) => x.status !== 'ok') ? { status: 'error', data: [] } : { status: 'ok', data: calcs[id].fn(...ins.map((x) => x.data)) };
        } else if (!(id in SNAP.data)) {
          r = { status: 'error', data: [] };
        } else {
          const out = loaders[id] ? loaders[id]({ answer: SNAP.data[id] }) : SNAP.data[id];
          r = { status: 'ok', data: Array.isArray(out) ? out : (out && out.rows) || [] };
        }
      } catch (e) { console.error('Daten ' + id, e); r = { status: 'error', data: [] }; }
      results[id] = r;
      return r;
    }
  };
  const run = () => {
    Object.entries(draws).forEach(([name, f]) => {
      document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => {
        try {
          if (typeof f === 'function') f(el);
          else if (!mounted.has(el)) mounted.set(el, f.mount(el));
          else if (f.update) f.update(el, mounted.get(el));
        } catch (e) { console.error('Zeichnung ' + name, e); }
      });
    });
  };
  const say = (t) => { const el = document.getElementById('va-stand'); if (el) el.textContent = t; };
  const fmtStand = (iso) => {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d).replace(',', ',') + ' Uhr';
  };
  window.vaBoot = async () => {
    run(); // Hintergrund und leere Rahmen sofort
    say('Daten werden geladen …');
    const db = window.claude && window.claude.use ? await window.claude.use('db') : null;
    if (!db) { say('Die gespeicherten Zahlen sind gerade nicht erreichbar. Bitte melde dich an oder lade die Seite neu.'); return; }
    let timer;
    const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), 10000); });
    try {
      const snap = await Promise.race([db.collection('snap').get(), timeout]);
      clearTimeout(timer);
      snap.docs.forEach((d) => {
        const v = d.data();
        if (d.id === 'meta') SNAP.meta = v;
        else if (v && 'answer' in v) SNAP.data[d.id] = v.answer;
      });
    } catch (e) { clearTimeout(timer); say('Die gespeicherten Zahlen konnten nicht geladen werden. Bitte lade die Seite neu.'); return; }
    if (!SNAP.meta) { say('Noch kein Stand gespeichert. Die erste Aktualisierung läuft gleich.'); return; }
    SNAP.params = SNAP.meta.params || {};
    say(`Stand: ${fmtStand(SNAP.meta.updated_at)} · aktualisiert sich zweimal täglich`);
    Object.keys(results).forEach((k) => delete results[k]);
    run();
    let rt;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(run, 250); });
  };
})();
