// Cockpit: Kennzahlen mit Vorzeitraum, Gewinnschwelle, Instrumente, Radare und Lagebericht.
// Frei gesetzte Richtwerte. ROAS, MER und Kosten je Neukunde messen sich stattdessen an der
// Gewinnschwelle, die aus der echten Warenmarge in Shopify berechnet wird.
window.vaTargets = {
  ctr: 1.5, cpc: 0.6, cpm: 15, click_to_purchase: 1.5, frequency_ok: 2.5, frequency_bad: 4.5,
  conv_rate: 2.5, aov: 90, returning_share: 10, gross_margin: 55, return_rate: 15
};
window.vaRateKeys = ['ctr', 'click_to_purchase', 'conv_rate', 'meta_share', 'returning_share', 'return_rate', 'gross_margin', 'cost_coverage'];

window.vaFmtKey = (k, v) => {
  if (v == null || Number.isNaN(v)) return '—';
  const F = vaFmt;
  const eur = ['spend', 'revenue', 'cpa', 'cpc', 'cpm', 'shop_sales', 'net_sales', 'aov', 'cost_per_order', 'cac', 'gross_profit', 'profit_after_ads', 'first_order_margin'];
  const pct = vaRateKeys;
  const int = ['purchases', 'reach', 'impressions', 'orders', 'sessions', 'new_customers'];
  if (eur.includes(k)) return F.eur(v);
  if (pct.includes(k)) return F.pct(v);
  if (int.includes(k)) return F.int(v);
  return F.dec2(v);
};

dash.loader('account_prev', { description: 'Zieht Käufe, Umsatz, Warenkörbe und Checkouts aus Metas Aktionslisten in eigene Spalten und macht Zahlen aus Text.', fn: ({answer}) => vaMetaRows(answer) });
dash.loader('shop_sessions', { description: 'Liest die Tabelle aus Shopifys Bericht und macht Zahlen aus Text.', fn: ({answer}) => vaShopRows(answer) });
dash.loader('shop_customers', { description: 'Liest die Tabelle aus Shopifys Bericht und macht Zahlen aus Text.', fn: ({answer}) => vaShopRows(answer) });

dash.calc('metrics', {
  inputs: ['account', 'account_prev', 'shop_total', 'shop_sessions', 'shop_customers'],
  title: 'Kennzahlen mit Vorzeitraum',
  description: 'Jede Kennzahl im gewählten Zeitraum, im gleich langen Zeitraum davor und die Veränderung. Meta-Werte aus dem Werbekonto, Shop-Werte aus Shopify. Warenmarge aus Shopify nur über Produkte mit Einkaufspreis; Rohertrag wird damit auf den ganzen Netto-Umsatz hochgerechnet. Gewinnschwelle = (1 + MwSt.-Satz) ÷ Warenmarge.',
  fn: (account, accountPrev, shopTotal, shopSessions, shopCustomers) => {
    const a = account[0] || {}, p = accountPrev[0] || {}, s = shopTotal[0] || {}, se = shopSessions[0] || {};
    const prevOf = (row, k) => row['comparison_' + k + '__previous_period'];
    const div = (x, y) => (x == null || y == null || !y) ? null : x / y;
    const pc = (x) => (x == null ? null : x * 100);
    const newC = shopCustomers.find((r) => r.new_or_returning_customer === 'New') || {};
    const retC = shopCustomers.find((r) => r.new_or_returning_customer === 'Returning') || {};
    const retRate = (ret, total) => (ret == null || total == null) ? null : div(-ret, total - ret) * 100;
    // Warenmarge (Anteil) über Produkte mit Einkaufspreis, MwSt.-Faktor aus Steuern ÷ Netto.
    const marginOf = (gm, gp, nsc) => (gm != null ? gm : div(gp, nsc));
    const mNow = marginOf(s.gross_margin, s.gross_profit, s.net_sales_with_cost_recorded);
    const mPrev = marginOf(prevOf(s, 'gross_margin'), prevOf(s, 'gross_profit'), prevOf(s, 'net_sales_with_cost_recorded'));
    const vatNow = s.taxes != null && s.net_sales ? 1 + s.taxes / s.net_sales : 1.19;
    const vatPrev = prevOf(s, 'taxes') != null && prevOf(s, 'net_sales') ? 1 + prevOf(s, 'taxes') / prevOf(s, 'net_sales') : 1.19;
    const gpEst = (ns, m) => (ns == null || m == null) ? null : ns * m;
    const be = (vat, m) => (m ? vat / m : null);
    const m = (key, label, now, prev, better) => {
      const rate = vaRateKeys.includes(key);
      const ok = now != null && prev != null;
      return {
        key: key, label: label, now: now == null ? null : now, prev: prev == null ? null : prev,
        change: (ok && prev !== 0) ? ((now - prev) / Math.abs(prev)) * 100 : null,
        diff: ok ? now - prev : null, rate: rate, better: better
      };
    };
    const firstOrder = (aov, vat, mg) => (aov == null || mg == null) ? null : aov / vat * mg;
    return [
      m('spend', 'Werbeausgaben', a.spend, p.spend, 'neutral'),
      m('revenue', 'Umsatz laut Meta', a.revenue, p.revenue, 'high'),
      m('roas', 'Umsatz pro Werbe-Euro', a.roas, p.roas, 'high'),
      m('purchases', 'Käufe laut Meta', a.purchases, p.purchases, 'high'),
      m('cpa', 'Kosten je Kauf', a.cost_per_purchase, p.cost_per_purchase, 'low'),
      m('ctr', 'Klickrate', a.ctr, p.ctr, 'high'),
      m('cpc', 'Kosten je Klick', a.cpc, p.cpc, 'low'),
      m('cpm', 'Kosten für 1.000 Anzeigen-Aufrufe', a.cpm, p.cpm, 'low'),
      m('frequency', 'Gesehen pro Person', a.frequency, p.frequency, 'low'),
      m('reach', 'Erreichte Personen', a.reach, p.reach, 'high'),
      m('impressions', 'Einblendungen', a.impressions, p.impressions, 'high'),
      m('click_to_purchase', 'Klicks, die kaufen', pc(div(a.purchases, a.link_clicks)), pc(div(p.purchases, p.link_clicks)), 'high'),
      m('shop_sales', 'Shop-Umsatz', s.total_sales, prevOf(s, 'total_sales'), 'high'),
      m('net_sales', 'Umsatz ohne MwSt.', s.net_sales, prevOf(s, 'net_sales'), 'high'),
      m('orders', 'Bestellungen', s.orders, prevOf(s, 'orders'), 'high'),
      m('aov', 'Durchschnitt je Bestellung', s.average_order_value, prevOf(s, 'average_order_value'), 'high'),
      m('sessions', 'Shop-Besuche', se.sessions, prevOf(se, 'sessions'), 'high'),
      m('conv_rate', 'Besucher, die kaufen', pc(se.conversion_rate), pc(prevOf(se, 'conversion_rate')), 'high'),
      m('mer', 'Gesamtumsatz pro Werbe-Euro', div(s.total_sales, a.spend), div(prevOf(s, 'total_sales'), p.spend), 'high'),
      m('meta_share', 'Umsatz, den Meta sich zurechnet', pc(div(a.revenue, s.total_sales)), pc(div(p.revenue, prevOf(s, 'total_sales'))), 'neutral'),
      m('new_customers', 'Neukunden', newC.customers, prevOf(newC, 'customers'), 'high'),
      m('cac', 'Kosten je Neukunde', div(a.spend, newC.customers), div(p.spend, prevOf(newC, 'customers')), 'low'),
      m('returning_share', 'Wiederkäufer', pc(div(retC.customers, s.customers)), pc(div(prevOf(retC, 'customers'), prevOf(s, 'customers'))), 'high'),
      m('return_rate', 'Retourenquote', retRate(s.returns, s.total_sales), retRate(prevOf(s, 'returns'), prevOf(s, 'total_sales')), 'low'),
      m('gross_margin', 'Gewinnanteil der Ware', pc(mNow), pc(mPrev), 'high'),
      m('cost_coverage', 'Umsatz mit Einkaufspreis', pc(div(s.net_sales_with_cost_recorded, s.net_sales)), pc(div(prevOf(s, 'net_sales_with_cost_recorded'), prevOf(s, 'net_sales'))), 'high'),
      m('gross_profit', 'Gewinn auf die Ware (geschätzt)', gpEst(s.net_sales, mNow), gpEst(prevOf(s, 'net_sales'), mPrev), 'high'),
      m('profit_after_ads', 'Übrig nach Ware & Werbung', (a.spend == null || gpEst(s.net_sales, mNow) == null) ? null : gpEst(s.net_sales, mNow) - a.spend,
        (p.spend == null || gpEst(prevOf(s, 'net_sales'), mPrev) == null) ? null : gpEst(prevOf(s, 'net_sales'), mPrev) - p.spend, 'high'),
      m('breakeven_roas', 'Mindestwert', be(vatNow, mNow), be(vatPrev, mPrev), 'low'),
      m('first_order_margin', 'Warengewinn 1. Bestellung', firstOrder(s.average_order_value, vatNow, mNow), firstOrder(prevOf(s, 'average_order_value'), vatPrev, mPrev), 'high')
    ];
  }
});

// Ziel je Kennzahl: dynamisch (Gewinnschwelle) oder Richtwert.
window.vaTargetOf = (key, by) => {
  const v = (k) => (by[k] ? by[k].now : null);
  if (key === 'roas' || key === 'mer') return v('breakeven_roas');
  if (key === 'cac') return v('first_order_margin');
  return vaTargets[key] != null ? vaTargets[key] : null;
};
window.vaVerdict = (key, value, by, better) => {
  const T = vaTargetOf(key, by);
  if (value == null || T == null || !T) return null;
  const r = better === 'low' ? (value > 0 ? T / value : 9) : value / T;
  if (r >= 1.15) return { level: 'good', text: 'Im Ziel', r };
  if (r >= 1) return { level: 'ok', text: 'Knapp im Ziel', r };
  if (r >= 0.85) return { level: 'warn', text: 'Knapp daneben', r };
  return { level: 'bad', text: 'Deutlich daneben', r };
};

dash.calc('scores', {
  inputs: ['metrics'],
  title: 'Bewertung 0–100',
  description: 'Jede Kennzahl als Punktzahl von 0 bis 100 gegen ihr Ziel: 100 heißt Ziel erreicht. Werbe-Rendite und Shop-Umsatz je Werbe-€ messen sich an der Gewinnschwelle und zählen im Gesamtwert dreifach.',
  fn: (metrics) => {
    const by = {}; metrics.forEach((r) => { by[r.key] = r; });
    const T = vaTargets;
    const score = (key, v, prevMode) => {
      if (v == null) return null;
      if (key === 'frequency') return Math.max(0, Math.min(100, ((T.frequency_bad - v) / (T.frequency_bad - T.frequency_ok)) * 100));
      const t = prevMode && (key === 'roas' || key === 'mer') ? (by.breakeven_roas || {}).prev : vaTargetOf(key, by);
      if (t == null) return null;
      const low = ['cpc', 'cpm', 'return_rate'].includes(key);
      if (low) return v <= 0 ? 100 : Math.min(100, (t / v) * 100);
      return Math.max(0, Math.min(100, (v / t) * 100));
    };
    const axes = [
      ['ads', 'roas', 'Umsatz pro Werbe-€', 3], ['ads', 'ctr', 'Klickrate', 1], ['ads', 'cpc', 'Kosten je Klick', 1], ['ads', 'cpm', 'Aufruf-Kosten', 1], ['ads', 'click_to_purchase', 'Klicks, die kaufen', 1], ['ads', 'frequency', 'Gesehen pro Person', 1],
      ['shop', 'mer', 'Gesamtumsatz pro Werbe-€', 3], ['shop', 'conv_rate', 'Besucher, die kaufen', 1], ['shop', 'aov', 'Bestellwert', 1], ['shop', 'returning_share', 'Wiederkäufer', 1], ['shop', 'gross_margin', 'Gewinnanteil Ware', 1], ['shop', 'return_rate', 'Retouren', 1]
    ];
    return axes.map(([group, key, axis, weight]) => {
      const r = by[key] || {};
      return { group, key, axis, weight, now: r.now, prev: r.prev, score_now: score(key, r.now, false), score_prev: score(key, r.prev, true) };
    });
  }
});

// ---------- helpers ----------
const vaNS = 'http://www.w3.org/2000/svg';
const vaSvg = (tag, attrs, parent) => {
  const e = document.createElementNS(vaNS, tag);
  Object.keys(attrs || {}).forEach((k) => e.setAttribute(k, attrs[k]));
  if (parent) parent.appendChild(e);
  return e;
};
const vaState = (el, d, fail) => {
  if (d.status === 'loading') { el.replaceChildren(); el.classList.add('dash-skeleton'); return false; }
  el.classList.remove('dash-skeleton');
  if (d.status !== 'ok') {
    const p = document.createElement('div'); p.className = 'va-err';
    p.textContent = d.status === 'error' ? fail : '';
    el.replaceChildren(p); return false;
  }
  return true;
};
const vaRow = (d, key) => (d.data || []).find((r) => r.key === key);
const vaBy = (d) => { const by = {}; (d.data || []).forEach((r) => { by[r.key] = r; }); return by; };
const de1 = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] }).format(',.1f');
const de0 = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] }).format(',.0f');
const vaTone = (row) => {
  if (!row || row.better === 'neutral') return '';
  const c = row.rate ? row.diff : row.change;
  if (c == null || Math.abs(row.rate ? c : c) < (row.rate ? 0.1 : 5)) return '';
  const up = c > 0;
  return (row.better === 'high' ? up : !up) ? 'va-good' : 'va-bad';
};
// Veränderung in Worten: Prozentpunkte bei Quoten, Faktor bei großen Sprüngen, sonst Prozent.
// Vergleichszeitraum in Alltagsworten, passend zum gewählten Zeitraum.
window.vaPrevWords = () => {
  const p = (dash.params() || {}).period || 'last_30d';
  if (p === 'last_7d') return { to: 'zur Vorwoche', in: 'in der Vorwoche', miss: 'Vorwoche fehlt' };
  if (p === 'last_14d') return { to: 'zu den 14 Tagen davor', in: 'in den 14 Tagen davor', miss: 'Vergleich fehlt' };
  if (p === 'last_90d') return { to: 'zu den 90 Tagen davor', in: 'in den 90 Tagen davor', miss: 'Vergleich fehlt' };
  return { to: 'zum Vormonat', in: 'im Vormonat', miss: 'Vormonat fehlt' };
};
window.vaDeltaText = (row) => {
  const w = vaPrevWords();
  if (!row || row.now == null || row.prev == null) return w.miss;
  const t = vaTone(row), tag = t === 'va-good' ? ' (besser)' : t === 'va-bad' ? ' (schlechter)' : '';
  if (row.rate) {
    if (Math.abs(row.diff) < 0.05) return '■ etwa gleich wie ' + w.in;
    return (row.diff > 0 ? '▲ ' : '▼ ') + de1(Math.abs(row.diff)).replace(/^0$/, '0') + ' Prozentpunkte ' + w.to + tag;
  }
  if (row.change == null) return w.miss;
  if (Math.abs(row.change) < 5) return '■ etwa gleich wie ' + w.in;
  if (row.change >= 100 && row.prev > 0) return '▲ ' + de1(row.now / row.prev) + '× so viel wie ' + w.in + tag;
  return (row.change > 0 ? '▲ ' : '▼ ') + de0(Math.abs(row.change)) + ' % ' + w.to + tag;
};

// ---------- value + delta in tiles ----------
dash.draw('mval', (el) => {
  const d = dash.data('metrics');
  if (d.status === 'loading') { el.textContent = ''; el.classList.add('dash-skeleton'); return; }
  el.classList.remove('dash-skeleton');
  const key = el.getAttribute('data-key');
  const r = d.status === 'ok' ? vaRow(d, key) : null;
  el.textContent = r ? vaFmtKey(key, r.now) : '—';
  el.classList.toggle('va-bad', !!(r && key === 'profit_after_ads' && r.now < 0));
});

dash.draw('delta', (el) => {
  const d = dash.data('metrics');
  if (d.status === 'loading') { el.textContent = ''; el.classList.add('dash-skeleton'); return; }
  el.classList.remove('dash-skeleton');
  const r = d.status === 'ok' ? vaRow(d, el.getAttribute('data-key')) : null;
  el.textContent = d.status === 'ok' ? vaDeltaText(r) : '—';
  el.title = r && r.prev != null ? `Davor: ${vaFmtKey(r.key, r.prev)}` : '';
  el.classList.remove('va-good', 'va-bad');
  const t = vaTone(r); if (t) el.classList.add(t);
});

// ---------- gauges (Tesla-Stil: dünner Bogen, große Zahl) ----------
window.vaGauges = {
  roas: { label: 'Umsatz pro Werbe-Euro', sub: 'Aus 1 € Werbung werden so viele € Umsatz (laut Meta)', min: 0, max: 5, better: 'high', tname: 'Mindestwert' },
  mer: { label: 'Gesamtumsatz pro Werbe-Euro', sub: 'Alle Shop-Verkäufe ÷ Werbekosten', min: 0, max: 8, better: 'high', tname: 'Mindestwert' },
  cac: { label: 'Kosten je Neukunde', sub: 'Meta-Ausgaben ÷ alle Neukunden', min: 0, max: 100, better: 'low', tname: 'Warengewinn 1. Bestellung' },
  conv_rate: { label: 'Besucher, die kaufen', sub: 'Anteil der Shop-Besuche mit Kauf', min: 0, max: 5, better: 'high', tname: 'Richtwert' },
  return_rate: { label: 'Retourenquote', sub: 'Anteil des Umsatzes, der zurückkam', min: 0, max: 40, better: 'low', tname: 'Richtwert' }
};
dash.draw('gauge', (el) => {
  const d = dash.data('metrics');
  if (!vaState(el, d, 'Messwert fehlt')) return;
  const key = el.getAttribute('data-key');
  const g = vaGauges[key];
  const by = vaBy(d);
  const r = by[key] || {};
  const hero = el.classList.contains('va-hero');
  const T = vaTargetOf(key, by);
  const max = Math.max(g.max, (T || 0) * 1.6, (r.now || 0) * 1.1);
  const W = Math.max(140, Math.min((el.clientWidth || 200) - 32, hero ? 360 : 220));
  const H = W * 0.74;
  const cx = W / 2, cy = W * 0.5, R = W * 0.42, sw = hero ? 5 : 4;
  const a0 = -Math.PI * 2 / 3, a1 = Math.PI * 2 / 3;
  const clamp = (v) => Math.max(g.min, Math.min(max, v));
  const ang = (v) => a0 + ((clamp(v) - g.min) / (max - g.min)) * (a1 - a0);
  const pt = (a, rad) => [cx + Math.sin(a) * rad, cy - Math.cos(a) * rad];
  const arc = (from, to, rad) => {
    const [x0, y0] = pt(from, rad), [x1, y1] = pt(to, rad);
    return `M${x0},${y0} A${rad},${rad} 0 ${to - from > Math.PI ? 1 : 0} 1 ${x1},${y1}`;
  };
  const verdict = vaVerdict(key, r.now, by, g.better);
  const svg = vaSvg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img',
    'aria-label': `${g.label}: ${vaFmtKey(key, r.now)}${T != null ? `, ${g.tname} ${vaFmtKey(key, T)}` : ''}` });
  vaSvg('path', { d: arc(a0, a1, R), fill: 'none', stroke: 'rgba(255,255,255,0.08)', 'stroke-width': sw, 'stroke-linecap': 'round' }, svg);
  if (r.now != null) {
    const col = !verdict ? '#f4f4f4' : verdict.level === 'bad' ? '#e31937' : verdict.level === 'warn' ? '#a2a3a5' : '#f4f4f4';
    vaSvg('path', { d: arc(a0, Math.max(a0 + 0.02, ang(r.now)), R), fill: 'none', stroke: col, 'stroke-width': sw, 'stroke-linecap': 'round', class: 'va-g-arc' }, svg);
  }
  if (T != null) {
    const [tx, ty] = pt(ang(T), R);
    vaSvg('circle', { cx: tx, cy: ty, r: hero ? 5 : 4, fill: '#000', stroke: '#3e6ae1', 'stroke-width': 2 }, svg);
  }
  [[a0, g.min, 'end'], [a1, max, 'start']].forEach(([a, v, anc]) => {
    const [ex, ey] = pt(a, R);
    const e = vaSvg('text', { x: ex + (anc === 'end' ? 9 : -9), y: ey + 4, 'text-anchor': anc === 'end' ? 'start' : 'end', class: 'va-g-end' }, svg);
    e.textContent = vaFmtKey(key, v).replace(/,0+(?=\D|$)/, '');
  });
  const val = vaSvg('text', { x: cx, y: cy + (hero ? 14 : 9), 'text-anchor': 'middle', class: 'va-g-val' + (hero ? ' va-g-hero' : '') }, svg);
  val.textContent = vaFmtKey(key, r.now);
  const box = document.createElement('div'); box.className = 'va-g-text';
  const nm = document.createElement('p'); nm.className = 'va-g-name'; nm.textContent = g.label;
  const v = document.createElement('p'); v.className = 'va-g-verdict' + (verdict ? ' va-' + verdict.level : '');
  v.textContent = verdict ? `${verdict.text} · ${g.tname} ${vaFmtKey(key, T)}` : '';
  const dl = document.createElement('p'); dl.className = 'va-g-delta';
  dl.textContent = vaDeltaText(r);
  const t = vaTone(r); if (t) dl.classList.add(t);
  const sub = document.createElement('p'); sub.className = 'va-g-sub'; sub.textContent = g.sub;
  box.append(nm, v, dl, sub);
  if (g.better === 'low') { const lo = document.createElement('p'); lo.className = 'va-g-low'; lo.textContent = 'weniger ist besser'; box.append(lo); }
  el.replaceChildren(svg, box);
});

// ---------- radar ----------
const vaRadar = (el, axes, series, label) => {
  const W = Math.max(240, el.clientWidth || 300);
  const R = Math.max(60, Math.min(W / 2 - 108, 140)), H = Math.round(2 * R + 92);
  const cx = W / 2, cy = H / 2;
  const n = axes.length;
  const ang = (i) => (i / n) * Math.PI * 2;
  const pt = (i, v) => [cx + Math.sin(ang(i)) * R * v / 100, cy - Math.cos(ang(i)) * R * v / 100];
  const svg = vaSvg('svg', { width: W, height: H, role: 'img', 'aria-label': label });
  [33, 66, 100].forEach((lv) => {
    vaSvg('polygon', { points: axes.map((_, i) => pt(i, lv).join(',')).join(' '), fill: 'none',
      stroke: lv === 100 ? 'rgba(62,106,225,0.55)' : 'rgba(255,255,255,0.06)', 'stroke-width': 1 }, svg);
  });
  axes.forEach((ax, i) => {
    const [x, y] = pt(i, 100);
    vaSvg('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: 'rgba(255,255,255,0.05)' }, svg);
    const [lx, ly] = pt(i, 118);
    const anchor = Math.abs(lx - cx) < 8 ? 'middle' : (lx > cx ? 'start' : 'end');
    const t = vaSvg('text', { x: lx, y: ly, 'text-anchor': anchor, class: 'va-r-lab' }, svg);
    t.textContent = ax.label;
    if (ax.sub) { const s = vaSvg('text', { x: lx, y: ly + 15, 'text-anchor': anchor, class: 'va-r-sub' }, svg); s.textContent = ax.sub; }
  });
  series.forEach((s) => {
    const pts = s.values.map((v, i) => pt(i, v == null ? 0 : Math.max(2, v)));
    vaSvg('polygon', { points: pts.map((p) => p.join(',')).join(' '), fill: s.fill || 'none', stroke: s.color,
      'stroke-width': s.width || 1.5, 'stroke-linejoin': 'round' }, svg);
    if (s.dots) pts.forEach((p) => vaSvg('circle', { cx: p[0], cy: p[1], r: 2.6, fill: s.color }, svg));
  });
  return svg;
};

// Gesamtwert je Bereich (gewichtet). Gedeckelt, damit er nicht dem Lagebericht widerspricht:
// liegt die Hauptkennzahl (dreifach gewichtet) unter dem Mindestwert, höchstens 60;
// liegt eine andere Kennzahl deutlich daneben (unter 85 Punkten), höchstens 80.
window.vaGroupScore = (rows, k) => {
  const v = rows.filter((r) => r[k] != null);
  const w = v.reduce((s, r) => s + r.weight, 0);
  if (!w) return null;
  let t = v.reduce((s, r) => s + r[k] * r.weight, 0) / w;
  if (v.some((r) => r.weight > 1 && r[k] < 100)) t = Math.min(t, 60);
  else if (v.some((r) => r.weight === 1 && r[k] < 85)) t = Math.min(t, 80);
  return t;
};
window.vaScoreWord = (t) => (t == null ? '' : t >= 85 ? 'gut' : t > 60 ? 'knapp' : 'schwach');
const vaRadarGroup = (el, group, label) => {
  vaRefit(el, () => vaRadarGroup(el, group, label));
  const d = dash.data('scores');
  if (!vaState(el, d, 'Die Bewertung konnte nicht berechnet werden.')) return;
  const rows = d.data.filter((r) => r.group === group);
  const axes = rows.map((r) => ({ label: r.axis, sub: vaFmtKey(r.key, r.now) }));
  const svg = vaRadar(el, axes, [
    { values: rows.map((r) => r.score_prev), color: 'rgba(255,255,255,0.18)', fill: 'rgba(255,255,255,0.04)', width: 1 },
    { values: rows.map((r) => r.score_now), color: '#f4f4f4', fill: 'rgba(255,255,255,0.08)', dots: true }
  ], label);
  const total = vaGroupScore(rows, 'score_now'), before = vaGroupScore(rows, 'score_prev');
  const sc = document.createElement('div'); sc.className = 'va-r-score';
  const big = document.createElement('span'); big.textContent = total == null ? '—' : String(Math.round(total));
  const small = document.createElement('span'); small.textContent = (total == null ? '' : ` von 100 · ${vaScoreWord(total)}`) + (before == null ? '' : ` · ${vaPrevWords().in} ${Math.round(before)}`);
  sc.append(big, small);
  el.replaceChildren(sc, svg);
};
dash.draw('radarAds', (el) => vaRadarGroup(el, 'ads', 'Bewertung der Werbung auf sechs Achsen, jetzt und davor'));
dash.draw('radarShop', (el) => vaRadarGroup(el, 'shop', 'Bewertung des Shops auf sechs Achsen, jetzt und davor'));

// ---------- Lagebericht: Regeln statt Prozent-Rangliste ----------
window.vaFindings = () => {
  const md = dash.data('metrics');
  if (md.status !== 'ok') return null;
  const by = vaBy(md);
  const v = (k) => (by[k] ? by[k].now : null);
  const F = (k, x) => vaFmtKey(k, x == null ? v(k) : x);
  const out = [];
  const add = (level, text, next) => out.push({ level, text, next });
  const be = v('breakeven_roas'), roas = v('roas');
  if (roas != null && be != null) {
    if (roas < be) add('bad', `Umsatz pro Werbe-Euro ${F('roas')} liegt unter dem Mindestwert ${F('roas', be)}: Die Werbung kostet mehr, als die verkaufte Ware an Gewinn bringt (laut Meta).`, `Anzeigen unter ${F('roas', be)} pausieren und das Budget auf die stärksten verschieben.`);
    else if (roas < be * 1.15) add('warn', `Umsatz pro Werbe-Euro ${F('roas')} liegt nur knapp über dem Mindestwert ${F('roas', be)}.`, 'Neue Motive testen, bevor das Budget steigt.');
    else add('good', `Umsatz pro Werbe-Euro ${F('roas')} liegt über dem Mindestwert ${F('roas', be)}.`);
  }
  const cov = v('cost_coverage');
  if (cov != null && cov < 90) add('warn', `Für ${de0(100 - cov)} % des Umsatzes fehlen Einkaufspreise in Shopify. Gewinn auf die Ware und Mindestwert sind deshalb mit den übrigen Produkten geschätzt.`, 'Einkaufspreise bei allen Produkten in Shopify eintragen.');
  const pad = v('profit_after_ads');
  if (pad != null) add(pad < 0 ? 'bad' : 'good', `Nach Ware und Werbung bleiben grob geschätzt ${F('profit_after_ads')} übrig.`, pad < 0 ? 'Werbebudget senken oder Preise prüfen.' : null);
  const cac = v('cac'), fo = v('first_order_margin');
  if (cac != null && fo != null) {
    if (cac > fo) add('warn', `Ein Neukunde kostet ${F('cac')}, die erste Bestellung bringt aber nur ${F('cac', fo)} Gewinn auf die Ware. Gewinn entsteht erst mit dem zweiten Kauf.`, 'Wiederkäufe anstoßen, z. B. mit einer E-Mail nach 30 Tagen.');
    else add('good', `Ein Neukunde kostet ${F('cac')} und bringt mit der ersten Bestellung ${F('cac', fo)} Gewinn auf die Ware.`);
  }
  const dd = dash.data('daily');
  if (dd.status === 'ok' && dd.data.length >= 14) {
    const rows = dd.data.filter((r) => r.cpm != null);
    const avg = (arr, k) => arr.reduce((s, r) => s + (r[k] || 0), 0) / (arr.length || 1);
    const first = rows.slice(0, 7), last = rows.slice(-7);
    const c0 = avg(first, 'cpm'), c1 = avg(last, 'cpm');
    if (c0 > 0 && c1 / c0 > 1.25) add('warn', `Anzeigen-Aufrufe werden teurer: 1.000 Aufrufe kosteten erst ${vaFmt.eur(c0)} jetzt ${vaFmt.eur(c1)} (erste gegen letzte Woche).`, 'Zielgruppe breiter fassen oder frische Motive einsetzen.');
    const t0 = avg(first, 'ctr'), t1 = avg(last, 'ctr');
    if (t0 > 0 && t1 / t0 < 0.8) add('warn', `Klickrate fällt: ${vaFmt.pct(t0)} in der ersten, ${vaFmt.pct(t1)} in der letzten Woche.`, 'Motive wechseln, die Anzeigen nutzen sich ab.');
  }
  const freq = v('frequency');
  if (freq != null && freq > 3.5) add('warn', `Jede Person sah die Werbung im Schnitt ${F('frequency')}-mal.`, 'Neue Motive oder breitere Zielgruppe, sonst sinkt die Klickrate.');
  const fd = dash.data('funnel');
  if (fd.status === 'ok' && fd.data[1] && fd.data[1].rate_prev != null && fd.data[1].rate_prev < 50)
    add('warn', `Nur ${de0(fd.data[1].rate_prev)} % der Klicks auf eine Anzeige laden die Shop-Seite.`, 'Ladezeit der Shop-Seite auf dem Handy prüfen.');
  const rr = v('return_rate');
  if (rr != null && rr > vaTargets.return_rate) add('warn', `Retourenquote ${F('return_rate')}.`, 'Größentabelle und Produktfotos prüfen.');
  const fin = dash.data('finance');
  if (fin.status === 'ok') {
    const f = {}; fin.data.forEach((r) => { f[r.key] = r.value; });
    if (f.receipts_missing > 0) add('warn', `${de0(f.receipts_missing)} Ausgaben ohne Beleg (${vaFmt.eur(f.receipts_missing_sum)}).`, 'Belege in Qonto nachreichen.');
    const spend = v('spend');
    if (spend && f.meta_paid != null && f.meta_paid < spend * 0.7) add('warn', `Qonto zeigt ${vaFmt.eur(f.meta_paid)} Abbuchungen von Meta, das Werbekonto ${vaFmt.eur(spend)}.`, 'Prüfen, ob Meta auch über eine andere Karte oder PayPal abbucht.');
    if (f.runway_months != null && f.runway_months < 3) add('bad', `Das Geld reicht bei den laufenden Ausgaben noch etwa ${de1(f.runway_months)} Monate.`, 'Ausgaben prüfen oder Einnahmen vorziehen.');
  }
  const order = { bad: 0, warn: 1, good: 2 };
  return out.sort((x, y) => order[x.level] - order[y.level]);
};

dash.draw('log', (el) => {
  const d = dash.data('metrics');
  if (!vaState(el, d, 'Keine Telemetrie.')) return;
  const items = vaFindings() || [];
  const mk = (l) => {
    const li = document.createElement('li'); li.className = 'va-log-' + l.level;
    const code = document.createElement('span'); code.className = 'va-log-code';
    code.textContent = l.level === 'good' ? 'Gut' : l.level === 'warn' ? 'Hinweis' : 'Achtung';
    const body = document.createElement('div');
    const t = document.createElement('p'); t.textContent = l.text; body.appendChild(t);
    if (l.next) { const n = document.createElement('p'); n.className = 'va-log-next'; n.textContent = 'Nächster Schritt: ' + l.next; body.appendChild(n); }
    li.append(code, body);
    return li;
  };
  const top = items.filter((l) => l.level !== 'good');
  const ul = document.createElement('ul'); ul.className = 'va-log-list';
  (top.length ? top : [{ level: 'good', text: 'Kurs stabil. Keine Warnung.' }]).forEach((l) => ul.appendChild(mk(l)));
  const det = document.createElement('details'); det.className = 'va-log-more';
  const sum = document.createElement('summary');
  const goods = items.filter((l) => l.level === 'good');
  const moves = d.data.filter((r) => r.better !== 'neutral' && r.prev != null && r.now != null && (r.rate ? Math.abs(r.diff) >= 0.5 : (r.change != null && Math.abs(r.change) >= 15)))
    .sort((x, y) => Math.abs(y.change || 0) - Math.abs(x.change || 0)).slice(0, 10);
  const top3 = moves.slice(0, 3), rest = moves.slice(3);
  sum.textContent = `${goods.length} Punkte im grünen Bereich · ${top3.length} größte Veränderungen`;
  const ul2 = document.createElement('ul'); ul2.className = 'va-log-list';
  goods.forEach((l) => ul2.appendChild(mk(l)));
  const mv = (r) => {
    const li = document.createElement('li'); li.className = 'va-log-move';
    const code = document.createElement('span'); code.className = 'va-log-code'; code.textContent = 'Verlauf';
    const body = document.createElement('p'); body.textContent = `${r.label}: ${vaFmtKey(r.key, r.prev)} → ${vaFmtKey(r.key, r.now)} (${vaDeltaText(r).replace(/^[▲▼■] /, '').replace(/ \((besser|schlechter)\)$/, ', $1')})`;
    li.append(code, body); return li;
  };
  top3.forEach((r) => ul2.appendChild(mv(r)));
  det.append(sum, ul2);
  if (rest.length) {
    const d2 = document.createElement('details'); d2.className = 'va-log-more va-log-rest';
    const s2 = document.createElement('summary'); s2.textContent = `${rest.length} weitere Veränderungen`;
    const ul3 = document.createElement('ul'); ul3.className = 'va-log-list';
    rest.forEach((r) => ul3.appendChild(mv(r)));
    d2.append(s2, ul3); det.append(d2);
  }
  el.replaceChildren(ul, det);
});

// ---------- Lage in einer Zeile je Abschnitt ----------
dash.draw('status', (el) => {
  const sec = el.getAttribute('data-key');
  const md = dash.data('metrics');
  if (md.status !== 'ok') { el.textContent = md.status === 'loading' ? 'Telemetrie wird empfangen …' : ''; return; }
  const by = vaBy(md);
  const v = (k) => (by[k] ? by[k].now : null);
  const F = (k, x) => vaFmtKey(k, x == null ? v(k) : x);
  let t = '';
  if (sec === 'cockpit') {
    const keys = Object.keys(vaGauges);
    const vs = keys.map((k) => ({ k, vd: vaVerdict(k, v(k), by, vaGauges[k].better) })).filter((x) => x.vd);
    const ok = vs.filter((x) => x.vd.r >= 1).length;
    const worst = vs.slice().sort((a, b) => a.vd.r - b.vd.r)[0];
    t = `${ok} von ${vs.length} Werten im Ziel.` + (worst && worst.vd.r < 1 ? ` Am weitesten daneben: ${vaGauges[worst.k].label}.` : '');
  } else if (sec === 'meta') {
    t = `${F('spend')} ausgegeben, ${F('purchases')} Käufe laut Meta, ${F('roas')} € Umsatz pro Werbe-Euro (Mindestwert ${F('roas', v('breakeven_roas'))}).`;
  } else if (sec === 'shop') {
    const o = by.orders || {};
    const fac = o.prev ? ` (${vaDeltaText(o).replace(/^[▲▼■] /, '').replace(/ \((besser|schlechter)\)$/, ', $1')})` : '';
    t = `${F('orders')} Bestellungen${fac}. Nach Ware und Werbung bleiben grob geschätzt ${F('profit_after_ads')} übrig.`;
  } else if (sec === 'finance') {
    const fd = dash.data('finance'), gd = dash.data('qonto_out_groups');
    if (fd.status !== 'ok') { el.textContent = fd.status === 'loading' ? 'Kontodaten werden empfangen …' : ''; return; }
    const f = {}; fd.data.forEach((r) => { f[r.key] = r.value; });
    const g = gd.status === 'ok' ? gd.data.filter((x) => !x.stock)[0] : null;
    t = `Verfügbar: ${vaFmt.eur(f.cash_total)}.` + (f.stock_out > 0 ? ` Wareneinkauf im Zeitraum: ${vaFmt.eur(f.stock_out)}.` : '') + (g ? ` Größter laufender Posten: ${g.label} (${vaFmt.eur(g.amount)}).` : '');
  }
  el.textContent = t;
});

dash.draw('targets', (el) => {
  const T = vaTargets;
  el.textContent = `Umsatz pro Werbe-Euro und Gesamtumsatz pro Werbe-Euro: Mindestwert aus dem Gewinnanteil deiner Ware. Kosten je Neukunde: höchstens der Warengewinn der ersten Bestellung. Frei gesetzte Richtwerte: Klickrate ${vaFmt.pct(T.ctr)}, Kosten je Klick ${vaFmt.eur(T.cpc)}, Kosten für 1.000 Anzeigen-Aufrufe ${vaFmt.eur(T.cpm)}, Klicks, die kaufen ${vaFmt.pct(T.click_to_purchase)}, gesehen pro Person höchstens ${vaFmt.dec2(T.frequency_ok)}-mal, Besucher, die kaufen ${vaFmt.pct(T.conv_rate)}, Durchschnitt je Bestellung ${vaFmt.eur(T.aov)}, Wiederkäufer ${vaFmt.pct(T.returning_share)}, Gewinnanteil der Ware ${vaFmt.pct(T.gross_margin)}, Retourenquote höchstens ${vaFmt.pct(T.return_rate)}.`;
});


// ---------- Bewertung als einfache Balken 0–100 ----------
dash.draw('scoreBars', (el) => {
  const d = dash.data('scores');
  if (!vaState(el, d, 'Die Bewertung konnte nicht berechnet werden.')) return;
  el.replaceChildren(...[['ads', 'Werbung'], ['shop', 'Shop']].map(([g, name]) => {
    const t = vaGroupScore(d.data.filter((r) => r.group === g), 'score_now');
    const word = vaScoreWord(t);
    const row = document.createElement('div'); row.className = 'va-sbar va-s-' + (word || 'none');
    const lab = document.createElement('span'); lab.className = 'va-sbar-l'; lab.textContent = name;
    const tr = document.createElement('span'); tr.className = 'va-sbar-t';
    tr.setAttribute('role', 'img'); tr.setAttribute('aria-label', `${name}: ${t == null ? 'keine Bewertung' : Math.round(t) + ' von 100, ' + word}`);
    const fill = document.createElement('span'); fill.className = 'va-sbar-f'; fill.style.width = `${t == null ? 0 : Math.max(2, t)}%`; tr.append(fill);
    const val = document.createElement('span'); val.className = 'va-sbar-v';
    const n = document.createElement('b'); n.textContent = t == null ? '—' : String(Math.round(t));
    val.append(n, document.createTextNode(t == null ? '' : ' / 100 · ' + word));
    row.append(lab, tr, val);
    return row;
  }));
});

// ---------- Ein-Zeilen-Zusammenfassungen für Aufklapper (data-draw="sum" data-key="…") ----------
window.vaSums = window.vaSums || {};
Object.assign(window.vaSums, {
  moreAds: () => {
    const a = dash.data('account'); if (a.status !== 'ok' || !a.data[0]) return '';
    const r = a.data[0], f = (k) => (r[k] == null ? '—' : vaField[k](r[k]));
    return `Klickrate ${f('ctr')} · Kosten je Klick ${f('cpc')} · ${f('reach')} Personen erreicht`;
  },
  clickpath: () => {
    const d = dash.data('funnel'); if (d.status !== 'ok' || !d.data.length) return '';
    const rows = d.data, last = rows[rows.length - 1];
    const worst = rows.slice(1).filter((r) => r.rate_prev != null).sort((a, b) => a.rate_prev - b.rate_prev)[0];
    return `${vaFmt.int(rows[0].count || 0)} Klicks → ${vaFmt.int(last.count || 0)} Käufe` + (worst ? ` · größte Lücke: ${worst.step} (${de0(worst.rate_prev)} %)` : '');
  },
  ads: () => {
    const d = dash.data('ads'); if (d.status !== 'ok') return '';
    const best = d.data.slice().sort((a, b) => (b.revenue - a.revenue) || (b.purchases - a.purchases))[0];
    const sold = d.data.filter((r) => (r.purchases || 0) > 0).length;
    return `${d.data.length} Anzeigen · ${sold} mit Käufen` + (best && best.revenue > 0 ? ` · beste: ${best.ad}` : '');
  },
  campaigns: () => {
    const d = dash.data('campaigns'); if (d.status !== 'ok') return '';
    const top = d.data.slice().sort((a, b) => (b.spend || 0) - (a.spend || 0))[0];
    return `${d.data.length} Kampagnen` + (top ? ` · größte: ${top.campaign} (${vaFmt.eur(top.spend || 0)})` : '');
  },
  moreShop: () => {
    const d = dash.data('metrics'); if (d.status !== 'ok') return '';
    const by = vaBy(d), F = (k) => vaFmtKey(k, by[k] ? by[k].now : null);
    return `Neukunden ${F('new_customers')} · Wiederkäufer ${F('returning_share')} · Gewinnanteil der Ware ${F('gross_margin')} · Mindestwert ${F('breakeven_roas')}`;
  },
  products: () => {
    const d = dash.data('shop_products'); if (d.status !== 'ok') return '';
    const rows = d.data.filter((r) => r.product_title);
    const top = rows.slice().sort((a, b) => (b.total_sales || 0) - (a.total_sales || 0))[0];
    return `${rows.length} Produkte` + (top ? ` · meistverkauft: ${top.product_title} (${vaFmt.eur(top.total_sales || 0)})` : '');
  },
  scores: () => {
    const d = dash.data('scores'); if (d.status !== 'ok') return '';
    const t = (g) => { const v = vaGroupScore(d.data.filter((r) => r.group === g), 'score_now'); return v == null ? '—' : Math.round(v); };
    return `Werbung ${t('ads')} · Shop ${t('shop')} von 100 · je sechs Teilwerte`;
  }
});
dash.draw('sum', (el) => {
  const f = vaSums[el.getAttribute('data-key')];
  let t = '';
  try { t = f ? f() : ''; } catch (e) { t = ''; }
  el.textContent = t || '';
});
