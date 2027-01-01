// Finanzen aus Qonto: Kontostände, Geldfluss im Zeitraum, Meta-Abbuchungen, offene Belege.
(() => {
const vaJson = (answer) => {
  if (typeof answer === 'string') { try { return JSON.parse(answer); } catch (e) { throw new Error('Qonto hat keine lesbaren Daten geliefert'); } }
  if (answer && answer.error) throw new Error(typeof answer.error === 'string' ? answer.error : (answer.error.message || 'Qonto hat einen Fehler gemeldet'));
  return answer || {};
};

dash.loader('qonto_accounts', { description: 'Liest Name, Saldo und Art (Qonto oder verknüpftes Fremdkonto wie PayPal) jedes Kontos und macht Zahlen aus Text.', fn: ({answer}) => {
  const a = vaJson(answer);
  const list = Array.isArray(a.bank_accounts) ? a.bank_accounts : [];
  return list.filter((b) => b.status !== 'closed').map((b) => ({
    name: b.name, balance: b.balance == null ? null : Number(b.balance), currency: b.currency,
    external: !!b.is_external_account, main: !!b.main
  }));
} });

dash.loader('qonto_tx', { description: 'Eine Zeile je gebuchter Transaktion des Hauptkontos: Datum, Gegenpartei, Kategorie, Betrag (Eingang positiv, Ausgang negativ), Kontostand danach und ob ein Beleg fehlt.', fn: ({answer}) => {
  const a = vaJson(answer);
  const list = Array.isArray(a.transactions) ? a.transactions : [];
  const more = a.meta && a.meta.total_pages > 1;
  const rows = list.map((t) => {
    const amt = Number(t.amount) || 0;
    const who = t.clean_counterparty_name || t.label || 'Unbekannt';
    return {
      day: (t.settled_at || t.emitted_at || '').slice(0, 10),
      at: t.settled_at || t.emitted_at || '',
      counterparty: who,
      category: (t.cashflow_category && t.cashflow_category.name) || null,
      subcategory: (t.cashflow_subcategory && t.cashflow_subcategory.name) || null,
      side: t.side,
      amount: t.side === 'debit' ? -amt : amt,
      balance_after: t.settled_balance == null ? null : Number(t.settled_balance),
      is_meta: /meta|facebk|facebook/i.test(who + ' ' + (t.label || '')),
      is_stock: t.side === 'debit' && /waren|material|stoff|textil|cotton|fabric|lager/i.test([who, t.label, t.cashflow_category && t.cashflow_category.name, t.cashflow_subcategory && t.cashflow_subcategory.name].join(' ')),
      receipt_missing: !!t.attachment_required && !(t.attachment_ids && t.attachment_ids.length),
      truncated: !!more
    };
  });
  return rows;
} });

// PayPal-Konto (in Qonto verknüpft): Kundenzahlungen und Rückzahlungen. Ohne Kundennamen.
dash.loader('paypal_tx', { description: 'Eine Zeile je Buchung des in Qonto verknüpften PayPal-Kontos: Datum, Art (Zahlung oder Rückzahlung) und Betrag. Kundennamen werden nicht übernommen.', fn: ({answer}) => {
  const a = vaJson(answer);
  const list = Array.isArray(a.transactions) ? a.transactions : [];
  const more = a.meta && a.meta.total_pages > 1;
  return list.map((t) => {
    const amt = Number(t.amount) || 0;
    const credit = t.side !== 'debit';
    return {
      day: (t.settled_at || t.emitted_at || '').slice(0, 10),
      at: t.settled_at || t.emitted_at || '',
      counterparty: credit ? 'PayPal-Zahlung' : 'PayPal-Rückzahlung',
      category: (t.cashflow_category && t.cashflow_category.name) || null,
      subcategory: null, side: t.side,
      amount: credit ? amt : -amt,
      balance_after: null, is_meta: false, is_stock: false, receipt_missing: false, paypal: true,
      truncated: !!more
    };
  });
} });

dash.calc('finance', {
  inputs: ['qonto_accounts', 'qonto_tx', 'paypal_tx'],
  title: 'Finanzkennzahlen',
  description: 'Kontostände aus Qonto (Geschäftskonto und verknüpftes PayPal-Konto), Ein- und Ausgänge beider Konten im gewählten Zeitraum, Meta-Abbuchungen und Qonto-Buchungen ohne Beleg.',
  fn: (qonto_accounts, qonto_tx, paypal_tx) => {
    const acc = qonto_accounts || [], qtx = qonto_tx || [], ptx = paypal_tx || [], tx = qtx.concat(ptx);
    const sum = (arr, f) => arr.reduce((s, r) => s + (f(r) || 0), 0);
    const qonto = sum(acc.filter((b) => !b.external), (b) => b.balance);
    const ext = sum(acc.filter((b) => b.external), (b) => b.balance);
    const inflow = sum(tx.filter((t) => t.amount > 0), (t) => t.amount);
    const outflow = -sum(tx.filter((t) => t.amount < 0), (t) => t.amount);
    const metaPaid = -sum(tx.filter((t) => t.amount < 0 && t.is_meta), (t) => t.amount);
    const stockOut = -sum(tx.filter((t) => t.amount < 0 && t.is_stock), (t) => t.amount);
    const opOut = outflow - stockOut;
    const days = tx.length ? Math.max(7, Math.round((Date.parse(tx.reduce((m, t) => (t.at > m ? t.at : m), '')) - Date.parse(tx.reduce((m, t) => (!m || t.at < m ? t.at : m), ''))) / 86400000) + 1) : null;
    const burnMonth = days ? (opOut - inflow) / days * 30 : null;
    const sales = sum(tx.filter((t) => t.amount > 0 && (t.category === 'Verkaufserlöse' || /stripe|shopify|paypal/i.test(t.counterparty))), (t) => t.amount);
    const inQonto = sum(qtx.filter((t) => t.amount > 0), (t) => t.amount);
    const inPaypal = sum(ptx.filter((t) => t.amount > 0), (t) => t.amount);
    const refundsPaypal = -sum(ptx.filter((t) => t.amount < 0), (t) => t.amount);
    const missing = qtx.filter((t) => t.receipt_missing && t.amount < 0); // nur Ausgaben brauchen einen Beleg
    const uncategorized = qtx.filter((t) => !t.category);
    return [
      { key: 'cash_total', label: 'Liquidität gesamt', value: qonto + ext },
      { key: 'cash_qonto', label: 'Qonto-Geschäftskonto', value: qonto },
      { key: 'cash_external', label: 'Verknüpfte Konten', value: ext },
      { key: 'inflow', label: 'Eingänge', value: inflow },
      { key: 'inflow_qonto', label: 'Eingänge Qonto-Geschäftskonto', value: inQonto },
      { key: 'inflow_paypal', label: 'Eingänge PayPal', value: inPaypal },
      { key: 'refunds_paypal', label: 'Rückzahlungen über PayPal', value: refundsPaypal },
      { key: 'paypal_count', label: 'PayPal-Zahlungen', value: ptx.filter((t) => t.amount > 0).length },
      { key: 'outflow', label: 'Ausgänge', value: outflow },
      { key: 'net_flow', label: 'Geld rein minus raus', value: inflow - outflow },
      { key: 'payouts', label: 'Shop-Auszahlungen', value: sales },
      { key: 'stock_out', label: 'Wareneinkauf', value: stockOut },
      { key: 'op_out', label: 'Laufende Ausgaben', value: opOut },
      { key: 'op_net', label: 'Laufend rein minus raus', value: inflow - opOut },
      { key: 'runway_months', label: 'Kassenreichweite', value: burnMonth > 0 ? (qonto + ext) / burnMonth : null },
      { key: 'meta_paid', label: 'Meta abgebucht', value: metaPaid },
      { key: 'receipts_missing', label: 'Belege fehlen', value: missing.length },
      { key: 'receipts_missing_sum', label: 'Belege fehlen (Summe)', value: -sum(missing.filter((t) => t.amount < 0), (t) => t.amount) },
      { key: 'uncategorized', label: 'Ohne Kategorie', value: uncategorized.length },
      { key: 'tx_count', label: 'Transaktionen', value: qtx.length },
      { key: 'truncated', label: 'Nur die neuesten 100', value: tx.some((t) => t.truncated) ? 1 : 0 }
    ];
  }
});

dash.calc('qonto_out_groups', {
  inputs: ['qonto_tx'],
  title: 'Ausgänge nach Kategorie',
  description: 'Summe der Ausgänge des Qonto-Hauptkontos im Zeitraum je Qonto-Kategorie; ohne Kategorie zählt der Empfänger. Wareneinkauf (Textil- und Materiallieferanten) ist eine eigene Gruppe.',
  fn: (qonto_tx) => {
    const m = new Map();
    (qonto_tx || []).filter((t) => t.amount < 0).forEach((t) => {
      const k = t.is_stock ? 'Wareneinkauf' : (t.subcategory || t.category || t.counterparty);
      const g = m.get(k) || { group: k, label: t.is_stock ? 'Wareneinkauf' : String(k).replace(/\s*\(.*\)\s*$/, ''), amount: 0, count: 0, categorized: !!t.category || t.is_stock, stock: !!t.is_stock };
      g.amount += -t.amount; g.count += 1; m.set(k, g);
    });
    return [...m.values()].sort((a, b) => b.amount - a.amount);
  }
});

dash.calc('qonto_balance', {
  inputs: ['qonto_tx'],
  title: 'Kontostand pro Tag',
  description: 'Kontostand des Qonto-Hauptkontos am Ende jedes Tages mit Buchung, aus dem Saldo nach der letzten Buchung des Tages.',
  fn: (qonto_tx) => {
    const m = new Map();
    [...(qonto_tx || [])].sort((a, b) => (a.at < b.at ? -1 : 1)).forEach((t) => {
      if (t.balance_after == null || !t.day) return;
      const o = m.get(t.day) || { day: t.day, balance: null, in: 0, out: 0 };
      o.balance = t.balance_after;
      if (t.amount > 0) o.in += t.amount; else o.out += -t.amount;
      m.set(t.day, o);
    });
    return [...m.values()];
  }
});

const de1 = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] }).format(',.1f');
const fShort = (s) => (s ? String(s).replace(/\s*\(.*\)\s*$/, '') : s);
const fRow = (d, key) => (d.status === 'ok' ? d.data.find((r) => r.key === key) : null);
const fFmt = (key, v) => {
  if (key === 'runway_months' && v == null) return 'ohne Verbrauch';
  if (v == null || isNaN(v)) return '—';
  if (['receipts_missing', 'uncategorized', 'tx_count'].includes(key)) return vaFmt.int(v);
  if (key === 'runway_months') return de1(v) + ' Monate';
  return vaFmt.eur(v);
};

dash.draw('fval', (el) => {
  const d = dash.data('finance');
  if (d.status === 'loading') { el.textContent = ''; el.classList.add('dash-skeleton'); return; }
  el.classList.remove('dash-skeleton');
  const key = el.getAttribute('data-key');
  const r = fRow(d, key);
  el.textContent = r ? fFmt(key, r.value) : '—';
  el.classList.toggle('va-bad', !!(r && ((key === 'op_net' && r.value < 0) || (key === 'runway_months' && r.value != null && r.value < 3))));
});

dash.draw('fnote', (el) => {
  const d = dash.data('finance');
  if (d.status !== 'ok') { el.textContent = ''; return; }
  const key = el.getAttribute('data-key');
  const g = (k) => (fRow(d, k) || {}).value;
  let t = '';
  if (key === 'cash_total') t = `Heute · Qonto-Geschäftskonto ${fFmt('x', g('cash_qonto'))} · PayPal ${fFmt('x', g('cash_external'))} (in Qonto verknüpft)`;
  else if (key === 'inflow') t = `Qonto-Geschäftskonto ${fFmt('x', g('inflow_qonto'))} · PayPal ${fFmt('x', g('inflow_paypal'))} (${vaFmt.int(g('paypal_count') || 0)} Zahlungen)`;
  else if (key === 'meta_paid') {
    const ad = dash.data('account'); const b = ad.status === 'ok' && ad.data[0] ? ad.data[0].spend : null;
    t = b == null ? 'Abbuchungen von Meta auf Qonto' : `Werbekonto: ${fFmt('x', b)} · Rest wird später abgebucht`;
  } else if (key === 'receipts_missing') t = `Ausgaben ohne Beleg: ${fFmt('x', g('receipts_missing_sum'))}`;
  else if (key === 'op_out') t = `Ohne Wareneinkauf · ${vaFmt.int(g('tx_count') || 0)} Buchungen${g('truncated') ? ' (neueste 100)' : ''}`;
  else if (key === 'runway_months') t = g('runway_months') == null ? 'Laufend kommt mehr rein als raus' : 'Wenn keine neue Ware gekauft wird. Verfügbares Geld ÷ laufender Verbrauch je Monat';
  else if (key === 'stock_out') t = 'Textil- und Materiallieferanten';
  else if (key === 'net_flow') {
    const gd = dash.data('qonto_out_groups'); const top = gd.status === 'ok' ? gd.data[0] : null;
    const rf = g('refunds_paypal');
    t = (top ? `Qonto und PayPal, inklusive Wareneinkauf · größter Posten: ${top.label} ${fFmt('x', top.amount)}` : 'Qonto und PayPal, inklusive Wareneinkauf') + (rf ? ` · PayPal-Rückzahlungen ${fFmt('x', rf)}` : '');
  }
  el.textContent = t;
});

dash.draw('balanceLine', function vaDrawBalance(el) {
  vaRefit(el, () => vaDrawBalance(el));
  const d = dash.data('qonto_balance');
  if (d.status === 'loading') { el.replaceChildren(); el.classList.add('dash-skeleton'); return; }
  el.classList.remove('dash-skeleton');
  if (d.status !== 'ok') { const p = document.createElement('div'); p.className = 'va-err'; p.textContent = d.status === 'error' ? 'Die Kontobewegungen konnten nicht geladen werden.' : ''; el.replaceChildren(p); return; }
  const rows = (d.data || []).map((r) => Object.assign({}, r, { date: vaFmt.parse(r.day) }));
  el.replaceChildren();
  if (rows.length < 2) { const p = document.createElement('div'); p.className = 'va-err'; p.textContent = 'Zu wenige Buchungen für einen Verlauf.'; el.appendChild(p); return; }
  const W = Math.max(el.clientWidth, 260), H = 220;
  const y = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.balance) || 1]).nice().range([H - 26, 8]);
  const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Kontostand des Qonto-Hauptkontos pro Tag');
  const yAxis = svg.append('g').call(d3.axisLeft(y).ticks(4).tickFormat((v) => vaFmt.eur(v).replace(',00', '')).tickSize(0));
  let ml = 0; yAxis.selectAll('text').each(function () { ml = Math.max(ml, this.getComputedTextLength()); });
  ml = Math.ceil(ml) + 10;
  yAxis.attr('transform', `translate(${ml},0)`).select('.domain').remove();
  const x = d3.scaleUtc().domain(d3.extent(rows, (r) => r.date)).range([ml + 4, W - 8]);
  svg.insert('g', ':first-child').selectAll('line').data(y.ticks(4)).join('line')
    .attr('x1', ml).attr('x2', W - 4).attr('y1', (v) => y(v)).attr('y2', (v) => y(v)).style('stroke', 'var(--cds-chart-grid)');
  svg.append('g').attr('transform', `translate(0,${H - 26})`)
    .call(d3.axisBottom(x).ticks(Math.max(2, Math.floor((W - ml) / 70))).tickSize(0).tickPadding(8).tickFormat(vaFmt.day))
    .select('.domain').style('stroke', 'var(--cds-chart-axis)');
  svg.append('path').datum(rows).attr('d', d3.area().curve(d3.curveStepAfter).x((r) => x(r.date)).y0(H - 26).y1((r) => y(r.balance)))
    .style('fill', 'rgba(77,163,255,0.08)');
  svg.append('path').datum(rows).attr('d', d3.line().curve(d3.curveStepAfter).x((r) => x(r.date)).y((r) => y(r.balance)))
    .style('fill', 'none').style('stroke', vaColor(2)).style('stroke-width', 1.6);
  const dot = svg.append('circle').attr('r', 4).style('fill', vaColor(0)).style('display', 'none');
  const tip = document.createElement('div'); tip.className = 'va-tip'; tip.hidden = true; el.appendChild(tip);
  const bis = d3.bisector((r) => r.date).center;
  svg.append('rect').attr('x', ml).attr('width', W - ml).attr('height', H).style('fill', 'transparent')
    .on('pointerenter pointermove', (ev) => {
      const [mx] = d3.pointer(ev);
      const i = bis(rows, x.invert(mx)); const r = rows[i];
      if (!r) return;
      dot.style('display', null).attr('cx', x(r.date)).attr('cy', y(r.balance));
      tip.replaceChildren();
      const b = document.createElement('b'); b.textContent = vaFmt.day(r.date);
      const l1 = document.createElement('div'); l1.textContent = `Kontostand ${vaFmt.eur(r.balance)}`;
      l1.setAttribute('data-source', 'qonto_balance'); l1.setAttribute('data-row', String(i)); l1.setAttribute('data-field', 'balance');
      const l2 = document.createElement('div'); l2.textContent = `Ein ${vaFmt.eur(r.in)} · Aus ${vaFmt.eur(r.out)}`;
      tip.append(b, l1, l2); tip.hidden = false;
      tip.style.left = `${Math.min(x(r.date) + 12, W - 180)}px`; tip.style.top = '8px';
    })
    .on('pointerleave', () => { dot.style('display', 'none'); tip.hidden = true; });
});

dash.draw('outGroups', (el) => {
  const d = dash.data('qonto_out_groups');
  if (d.status === 'loading') { el.replaceChildren(); el.classList.add('dash-skeleton'); return; }
  el.classList.remove('dash-skeleton');
  if (d.status !== 'ok') { const p = document.createElement('div'); p.className = 'va-err'; p.textContent = d.status === 'error' ? 'Die Ausgänge konnten nicht geladen werden.' : ''; el.replaceChildren(p); return; }
  const rows = (d.data || []).filter((r) => !r.stock).slice(0, 8);
  if (!rows.length) { const p = document.createElement('div'); p.className = 'va-err'; p.textContent = 'Keine laufenden Ausgaben in diesem Zeitraum.'; el.replaceChildren(p); return; }
  const max = rows[0].amount || 1;
  el.replaceChildren(...rows.map((r, i) => {
    const row = document.createElement('div'); row.className = 'va-frow';
    const lab = document.createElement('div'); lab.textContent = r.label; lab.title = r.group;
    if (!r.categorized) lab.classList.add('va-dim');
    const wrap = document.createElement('div'); wrap.className = 'va-fbar-wrap';
    const bar = document.createElement('div'); bar.className = 'va-fbar';
    bar.style.width = `calc((100% - 8em) * ${Math.max(0.01, r.amount / max)})`; bar.style.background = /Digitale Kampagnen|Marketing/.test(r.group) ? vaColor(2) : (r.categorized ? vaColor(0) : '#5c5e62');
    const val = document.createElement('span'); val.className = 'va-fval';
    val.setAttribute('data-source', 'qonto_out_groups'); val.setAttribute('data-field', 'amount'); val.setAttribute('data-row', String(i));
    val.textContent = vaFmt.eur(r.amount);
    wrap.append(bar, val);
    row.append(lab, wrap);
    return row;
  }));
});

dash.draw('txRows', (el) => {
  const d = dash.data('qonto_tx');
  if (d.status === 'loading') { el.replaceChildren(); el.classList.add('dash-skeleton'); return; }
  el.classList.remove('dash-skeleton');
  const td = (txt, cls) => { const c = document.createElement('td'); c.textContent = txt; if (cls) c.className = cls; return c; };
  if (d.status !== 'ok') { const tr = document.createElement('tr'); const c = td(d.status === 'error' ? 'Die Transaktionen konnten nicht geladen werden.' : ''); c.colSpan = 5; tr.appendChild(c); el.replaceChildren(tr); return; }
  const rows = (d.data || []).map((r, i) => Object.assign({ i }, r)).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 10);
  el.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr'); tr.setAttribute('data-row', String(r.i));
    tr.append(
      td(r.day ? vaFmt.day(vaFmt.parse(r.day)) : '—'),
      td(r.counterparty),
      td(r.is_stock ? 'Wareneinkauf' : (fShort(r.subcategory || r.category) || 'ohne Kategorie'), (r.category || r.is_stock) ? '' : 'va-dim'),
      r.amount > 0 ? td('—', 'va-dim') : td(r.receipt_missing ? 'fehlt' : '✓', r.receipt_missing ? 'va-bad' : 'va-good'),
      td(vaFmt.eur(r.amount), r.amount < 0 ? '' : 'va-good')
    );
    return tr;
  }));
});

window.vaSums = window.vaSums || {};
Object.assign(window.vaSums, {
  moreFin: () => {
    const d = dash.data('finance'); if (d.status !== 'ok') return '';
    const g = (k) => (fRow(d, k) || {}).value;
    return `Wareneinkauf ${fFmt('stock_out', g('stock_out'))} · Geld rein minus raus ${fFmt('net_flow', g('net_flow'))} · ${fFmt('receipts_missing', g('receipts_missing'))} Ausgaben ohne Beleg`;
  },
  balance: () => {
    const d = dash.data('qonto_balance'); if (d.status !== 'ok' || !d.data.length) return '';
    const r = d.data[d.data.length - 1];
    return `Zuletzt ${vaFmt.eur(r.balance)} am ${vaFmt.day(vaFmt.parse(r.day))}`;
  },
  out: () => {
    const d = dash.data('qonto_out_groups'); if (d.status !== 'ok') return '';
    const rows = d.data.filter((r) => !r.stock);
    return rows.length ? `Größter Posten: ${rows[0].label} (${vaFmt.eur(rows[0].amount)}) · ${rows.length} Posten` : '';
  },
  tx: () => {
    const d = dash.data('qonto_tx'); if (d.status !== 'ok') return '';
    const top = d.data.slice().sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 10);
    const miss = top.filter((r) => r.amount < 0 && r.receipt_missing).length;
    return top.length ? `Die ${top.length} größten · größte: ${top[0].counterparty} (${vaFmt.eur(top[0].amount)})` + (miss ? ` · ${miss} ohne Beleg` : '') : '';
  }
});
})();
