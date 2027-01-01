const de = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ' €'] });
window.vaFmt = {
  eur: de.format('$,.2f'),
  eur0: de.format('$,.0f'),
  int: de.format(',.0f'),
  dec2: de.format(',.2f'),
  pct: (v) => de.format(',.2f')(v) + ' %',
  day: d3.utcFormat('%d.%m.'),
  dayLong: d3.utcFormat('%d.%m.%Y'),
  parse: d3.utcParse('%Y-%m-%d')
};
window.vaField = {
  spend: (v) => vaFmt.eur(v), revenue: (v) => vaFmt.eur(v), cost_per_purchase: (v) => vaFmt.eur(v),
  cpc: (v) => vaFmt.eur(v), cpm: (v) => vaFmt.eur(v), roas: (v) => vaFmt.dec2(v),
  ctr: (v) => vaFmt.pct(v), frequency: (v) => vaFmt.dec2(v),
  purchases: (v) => vaFmt.int(v), reach: (v) => vaFmt.int(v), impressions: (v) => vaFmt.int(v),
  link_clicks: (v) => vaFmt.int(v),
  total_sales: (v) => vaFmt.eur(v), net_sales: (v) => vaFmt.eur(v), average_order_value: (v) => vaFmt.eur(v),
  orders: (v) => vaFmt.int(v), mer: (v) => vaFmt.dec2(v), cost_per_order: (v) => vaFmt.eur(v),
  meta_share: (v) => de.format(',.0f')(v) + ' %'
};
window.vaShopRange = { last_7d: 'SINCE -7d UNTIL yesterday', last_14d: 'SINCE -14d UNTIL yesterday', last_30d: 'SINCE -30d UNTIL yesterday', last_90d: 'SINCE -90d UNTIL yesterday', this_month: 'DURING this_month', last_month: 'DURING last_month' };
window.vaPeriods = { last_7d: 'letzte 7 Tage', last_14d: 'letzte 14 Tage', last_30d: 'letzte 30 Tage', last_90d: 'letzte 90 Tage', this_month: 'dieser Monat', last_month: 'letzter Monat' };
window.vaReady = (el, d, failText) => {
  if (d.status === 'ok') { el.classList.remove('dash-skeleton'); return true; }
  if (d.status === 'loading') { el.replaceChildren(); el.classList.add('dash-skeleton'); return false; }
  el.classList.remove('dash-skeleton');
  if (d.status === 'error') { const p = document.createElement('div'); p.className = 'va-err'; p.textContent = failText; el.replaceChildren(p); }
  else el.replaceChildren();
  return false;
};
// Tesla-like palette: white, graphite, one blue accent, light blue
window.vaPalette = ['#f4f4f4', '#3a3d42', '#3e6ae1', '#8aa4f0'];
window.vaColor = (i) => vaPalette[i % vaPalette.length];
// Zeichnet ein Diagramm neu, sobald sich seine Breite ändert, z. B. wenn ein Aufklapper
// (details) geöffnet wird: geschlossen ist die Breite 0, das erste Bild wäre zu schmal.
window.vaRefit = (el, redraw) => {
  el.__vaRedraw = redraw; el.__vaW = el.clientWidth;
  if (el.__vaRO || typeof ResizeObserver === 'undefined') return;
  el.__vaRO = new ResizeObserver(() => {
    const w = el.clientWidth;
    if (w > 0 && Math.abs(w - el.__vaW) > 1) { el.__vaW = w; el.__vaRedraw(); }
  });
  el.__vaRO.observe(el);
};
window.vaSums = window.vaSums || {};

// The same-length window right before the chosen one, in the shop's time zone (Europe/Berlin).
window.vaPrevRange = (period) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const t = new Date(today + 'T00:00:00Z');
  const day = 86400000, iso = (d) => d.toISOString().slice(0, 10);
  let s, u;
  const n = { last_7d: 7, last_14d: 14, last_30d: 30, last_90d: 90 }[period];
  if (n) { u = new Date(t - day); s = new Date(t - n * day); }
  else if (period === 'this_month') { s = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1)); u = t; }
  else { s = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 1, 1)); u = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 0)); }
  const len = Math.round((u - s) / day) + 1;
  const pu = new Date(s - day), ps = new Date(pu - (len - 1) * day);
  return { prev_since: iso(ps), prev_until: iso(pu), cur_since: iso(s), cur_until: iso(u) };
};
dash.setParams(vaPrevRange(dash.params().period || 'last_30d'));

const vaSeg = document.getElementById('va-period');
if (vaSeg) {
  const mark = () => { const cur = dash.params().period || 'last_30d'; vaSeg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.period === cur))); };
  mark();
  vaSeg.addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-period]'); if (!b) return;
    const v = b.dataset.period;
    dash.setParams(Object.assign({ period: v, shop_range: vaShopRange[v] }, vaPrevRange(v)));
    mark();
  });
}
document.querySelectorAll('.va-c0').forEach((e) => { e.style.background = vaColor(0); });
document.querySelectorAll('.va-c1').forEach((e) => { e.style.background = vaColor(1); });
document.querySelectorAll('.va-c2').forEach((e) => { e.style.background = vaColor(2); });

window.vaMetaRows = (answer) => {
  if (answer && answer.error) throw new Error(typeof answer.error === 'string' ? answer.error : (answer.error.message || 'Meta hat einen Fehler gemeldet'));
  const list = (answer && Array.isArray(answer.data)) ? answer.data : [];
  const num = (v) => (v == null || v === '') ? null : Number(v);
  const act = (arr, t) => { const a = (arr || []).find((x) => x.action_type === t); return a ? Number(a.value) : 0; };
  const actOrNull = (arr, t) => { const a = (arr || []).find((x) => x.action_type === t); return a ? Number(a.value) : null; };
  const rows = list.map((r) => {
    const purchases = act(r.actions, 'purchase');
    const o = {
      day: r.date_start, campaign_id: r.campaign_id, campaign: r.campaign_name,
      ad_id: r.ad_id, ad: r.ad_name, adset: r.adset_name,
      spend: num(r.spend), impressions: num(r.impressions), reach: num(r.reach), frequency: num(r.frequency),
      clicks: num(r.clicks), link_clicks: num(r.inline_link_clicks), ctr: num(r.inline_link_click_ctr),
      cpc: num(r.cost_per_inline_link_click), cpm: num(r.cpm),
      landing_page_views: act(r.actions, 'landing_page_view'), add_to_cart: act(r.actions, 'add_to_cart'),
      initiate_checkout: act(r.actions, 'initiate_checkout'), purchases: purchases,
      revenue: act(r.action_values, 'purchase'),
      roas: r.purchase_roas && r.purchase_roas[0] ? Number(r.purchase_roas[0].value) : (purchases === 0 ? 0 : null),
      cost_per_purchase: actOrNull(r.cost_per_action_type, 'purchase')
    };
    Object.keys(o).forEach((k) => { if (o[k] === undefined) delete o[k]; });
    return o;
  });
  return { rows: rows, truncated: !!(answer && answer.paging && answer.paging.next) };
};
dash.loader('account', { description: 'Zieht Käufe, Umsatz, Warenkörbe und Checkouts aus Metas Aktionslisten in eigene Spalten und macht Zahlen aus Text.', fn: ({answer}) => vaMetaRows(answer) });
dash.loader('daily', { description: 'Zieht Käufe, Umsatz, Warenkörbe und Checkouts aus Metas Aktionslisten in eigene Spalten und macht Zahlen aus Text.', fn: ({answer}) => vaMetaRows(answer) });
dash.loader('campaigns', { description: 'Zieht Käufe, Umsatz, Warenkörbe und Checkouts aus Metas Aktionslisten in eigene Spalten und macht Zahlen aus Text.', fn: ({answer}) => vaMetaRows(answer) });
dash.loader('ads', { description: 'Zieht Käufe, Umsatz, Warenkörbe und Checkouts aus Metas Aktionslisten in eigene Spalten und macht Zahlen aus Text.', fn: ({answer}) => vaMetaRows(answer) });

window.vaShopRows = (answer) => {
  if (answer && Array.isArray(answer.errors) && answer.errors.length) throw new Error(answer.errors.map((e) => e.message).join('; '));
  const q = answer && answer.data && answer.data.shopifyqlQuery;
  if (!q) throw new Error('Shopify hat keine Berichtsdaten geliefert');
  if (q.parseErrors && q.parseErrors.length) throw new Error(q.parseErrors.join('; '));
  const cols = (q.tableData && q.tableData.columns) || [];
  const rows = (q.tableData && q.tableData.rows) || [];
  const numeric = new Set(cols.filter((c) => ['MONEY', 'INTEGER', 'FLOAT', 'PERCENT', 'NUMBER', 'DECIMAL'].includes(c.dataType)).map((c) => c.name));
  return { columns: cols.map((c) => c.name), rows: rows.map((r) => { const o = {}; cols.forEach((c) => { const v = r[c.name]; o[c.name] = (numeric.has(c.name) && v != null && v !== '') ? Number(v) : (v === undefined ? null : v); }); return o; }) };
};
dash.loader('shop_total', { description: 'Liest die Tabelle aus Shopifys Bericht und macht Zahlen aus Text.', fn: ({answer}) => vaShopRows(answer) });
dash.loader('shop_daily', { description: 'Liest die Tabelle aus Shopifys Bericht und macht Zahlen aus Text.', fn: ({answer}) => vaShopRows(answer) });
dash.loader('shop_products', { description: 'Liest die Tabelle aus Shopifys Bericht und macht Zahlen aus Text.', fn: ({answer}) => vaShopRows(answer) });

dash.calc('shop_vs_meta', {
  inputs: ['account', 'shop_total'],
  title: 'Shop gegen Meta',
  description: 'MER (Shop-Umsatz je 1 € Meta-Ausgaben), Meta-Ausgaben je Shop-Bestellung und der Anteil des Shop-Umsatzes, den Meta seinen Anzeigen zuschreibt.',
  fn: (account, shop) => {
    const a = account[0], s = shop[0];
    if (!a || !s) return [];
    return [{
      mer: a.spend ? s.total_sales / a.spend : null,
      cost_per_order: s.orders ? a.spend / s.orders : null,
      meta_share: s.total_sales ? (a.revenue / s.total_sales) * 100 : null
    }];
  }
});

dash.calc('daily_join', {
  inputs: ['daily', 'shop_daily'],
  title: 'Meta und Shopify pro Tag',
  description: 'Stellt Metas Tageswerte und Shopifys Tagesumsatz nach Datum nebeneinander.',
  fn: (meta, shop) => {
    const byDay = new Map();
    meta.forEach((r) => byDay.set(r.day, { day: r.day, spend: r.spend, revenue: r.revenue, purchases: r.purchases, link_clicks: r.link_clicks, shop_sales: null, shop_orders: null }));
    shop.forEach((r) => {
      const k = String(r.day).slice(0, 10);
      const o = byDay.get(k) || { day: k, spend: null, revenue: null, purchases: null, link_clicks: null };
      o.shop_sales = r.total_sales; o.shop_orders = r.orders;
      byDay.set(k, o);
    });
    return Array.from(byDay.values()).sort((a, b) => (a.day < b.day ? -1 : 1));
  }
});

dash.calc('funnel', {
  inputs: ['account'],
  title: 'Vom Klick zum Kauf',
  description: 'Die Schritte vom Klick auf die Anzeige bis zum Kauf laut Meta-Pixel und welcher Anteil aus dem vorigen Schritt weiterkommt.',
  fn: (account) => {
    const r = account[0];
    if (!r) return [];
    const steps = [['Klicks auf Anzeige', 'link_clicks'], ['Shop-Seite geladen', 'landing_page_views'], ['In den Warenkorb', 'add_to_cart'], ['Kasse geöffnet', 'initiate_checkout'], ['Gekauft', 'purchases']];
    return steps.map(([step, f], i) => {
      const prev = i === 0 ? null : r[steps[i - 1][1]];
      return { step: step, count: r[f], rate_prev: prev ? (r[f] / prev) * 100 : null };
    });
  }
});
