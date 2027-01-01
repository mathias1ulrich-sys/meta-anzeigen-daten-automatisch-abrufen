dash.draw('periodLabel', (el) => {
  const p = dash.params();
  const f = (s) => { const t = vaFmt.parse(s || ''); return t ? vaFmt.day(t) : '—'; };
  const y = (p.cur_until || '').slice(0, 4);
  if (!p.cur_since || !p.prev_since) { el.textContent = ''; return; }
  el.textContent = `${f(p.cur_since)}–${f(p.cur_until)}${y} · verglichen mit ${f(p.prev_since)}–${f(p.prev_until)}`;
});

dash.draw('kpi', (el) => {
  const d = dash.data(el.getAttribute('data-source') || 'account');
  const f = el.getAttribute('data-field');
  if (d.status === 'loading') { el.textContent = ''; el.classList.add('dash-skeleton'); return; }
  el.classList.remove('dash-skeleton');
  const r = d.status === 'ok' ? d.data[0] : null;
  const v = r ? r[f] : null;
  el.textContent = (v == null || Number.isNaN(v)) ? '—' : (vaField[f] ? vaField[f](v) : String(v));
});

dash.draw('bestAd', (el) => {
  const d = dash.data('ads');
  if (d.status === 'loading') { el.textContent = ''; el.classList.add('dash-skeleton'); return; }
  el.classList.remove('dash-skeleton');
  if (d.status !== 'ok' || !d.data.length) { el.textContent = '—'; return; }
  const best = d.data.slice().sort((a, b) => (b.revenue - a.revenue) || (b.purchases - a.purchases))[0];
  el.textContent = best && best.revenue > 0 ? best.ad : '—';
});

dash.draw('daily', function vaDrawDaily(el) {
  vaRefit(el, () => vaDrawDaily(el));
  const d = dash.data('daily_join');
  if (!vaReady(el, d, 'Die Tageswerte konnten nicht geladen werden.')) return;
  const rows = (d.data || []).filter((r) => r.day).map((r) => Object.assign({}, r, { date: vaFmt.parse(r.day) }));
  el.replaceChildren();
  if (!rows.length) { const p = document.createElement('div'); p.className = 'va-err'; p.textContent = 'Keine Ausgaben in diesem Zeitraum.'; el.appendChild(p); return; }
  const W = Math.max(el.clientWidth, 260), H = 240;
  const yMax = d3.max(rows, (r) => Math.max(r.spend || 0, r.revenue || 0, r.shop_sales || 0)) || 1;
  const y = d3.scaleLinear().domain([0, yMax]).nice().range([H - 26, 8]);
  const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
    .attr('aria-label', 'Werbeausgaben und Umsatz pro Tag im gewählten Zeitraum');
  const yAxis = svg.append('g');
  yAxis.call(d3.axisLeft(y).ticks(5).tickFormat((v) => vaFmt.eur0(v)).tickSize(0));
  let ml = 0; yAxis.selectAll('text').each(function () { ml = Math.max(ml, this.getComputedTextLength()); });
  ml = Math.ceil(ml) + 10;
  yAxis.attr('transform', `translate(${ml},0)`).select('.domain').remove();
  const x = d3.scaleBand().domain(rows.map((r) => r.day)).range([ml, W - 4]).padding(0.25);
  svg.insert('g', ':first-child').selectAll('line').data(y.ticks(5)).join('line')
    .attr('x1', ml).attr('x2', W - 4).attr('y1', (v) => y(v)).attr('y2', (v) => y(v)).style('stroke', 'var(--cds-chart-grid)');
  const every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor((W - ml) / 48))));
  svg.append('g').attr('transform', `translate(0,${H - 26})`)
    .call(d3.axisBottom(x).tickSize(0).tickPadding(8).tickValues(rows.filter((_, i) => i % every === 0).map((r) => r.day)).tickFormat((v) => vaFmt.day(vaFmt.parse(v))))
    .select('.domain').style('stroke', 'var(--cds-chart-axis)');
  svg.append('g').selectAll('rect').data(rows).join('rect')
    .attr('x', (r) => x(r.day)).attr('width', x.bandwidth())
    .attr('y', (r) => y(Math.max(0, r.shop_sales || 0))).attr('height', (r) => y(0) - y(Math.max(0, r.shop_sales || 0)))
    .attr('rx', 3).style('fill', vaColor(1));
  const line = d3.line().x((r) => x(r.day) + x.bandwidth() / 2).y((r) => y(r.spend || 0));
  svg.append('path').datum(rows).attr('d', d3.line().x((r) => x(r.day) + x.bandwidth() / 2).y((r) => y(r.revenue || 0)))
    .style('fill', 'none').style('stroke', vaColor(2)).style('stroke-width', 1.5);
  svg.append('path').datum(rows).attr('d', line).style('fill', 'none').style('stroke', vaColor(0)).style('stroke-width', 2);
  svg.append('g').selectAll('circle').data(rows).join('circle')
    .attr('cx', (r) => x(r.day) + x.bandwidth() / 2).attr('cy', (r) => y(r.spend || 0)).attr('r', rows.length > 45 ? 0 : 2.5).style('fill', vaColor(0));
  const tip = document.createElement('div'); tip.className = 'va-tip'; tip.hidden = true; el.appendChild(tip);
  const hl = svg.append('rect').attr('y', 8).attr('height', H - 34).style('fill', 'var(--cds-chart-grid)').style('opacity', 0.35).style('display', 'none');
  svg.append('g').selectAll('rect').data(rows).join('rect')
    .attr('x', (r) => x(r.day) - x.step() * x.paddingInner() / 2).attr('width', x.step()).attr('y', 0).attr('height', H)
    .style('fill', 'transparent')
    .on('pointerenter pointermove', (ev, r) => {
      hl.style('display', null).attr('x', x(r.day)).attr('width', x.bandwidth());
      tip.replaceChildren();
      const add = (k, v) => { const div = document.createElement('div'); if (k) { const s = document.createElement('span'); s.className = 'k'; s.textContent = k + ' '; div.appendChild(s); } div.appendChild(document.createTextNode(v)); tip.appendChild(div); };
      add('', vaFmt.dayLong(r.date));
      add('Shop-Umsatz', r.shop_sales == null ? '—' : vaFmt.eur(r.shop_sales));
      add('Bestellungen', r.shop_orders == null ? '—' : vaFmt.int(r.shop_orders));
      add('Meta-Ausgaben', vaFmt.eur(r.spend || 0));
      add('Umsatz laut Meta', vaFmt.eur(r.revenue || 0));
      add('Käufe laut Meta', vaFmt.int(r.purchases || 0));
      add('Linkklicks', vaFmt.int(r.link_clicks || 0));
      tip.hidden = false;
      const cx = x(r.day) + x.bandwidth() / 2;
      const tw = tip.offsetWidth;
      tip.style.left = Math.min(Math.max(0, cx - tw / 2), W - tw) + 'px';
      tip.style.top = '0px';
    })
    .on('pointerleave', () => { tip.hidden = true; hl.style('display', 'none'); });
});

window.vaLine = (el, field, fmt, color, label) => {
  vaRefit(el, () => vaLine(el, field, fmt, color, label));
  const d = dash.data('daily');
  if (!vaReady(el, d, 'Die Tageswerte konnten nicht geladen werden.')) return;
  const rows = d.data.filter((r) => r.day && r[field] != null).map((r) => Object.assign({}, r, { date: vaFmt.parse(r.day) }));
  el.replaceChildren();
  if (!rows.length) { const p = document.createElement('div'); p.className = 'va-err'; p.textContent = 'Keine Werte in diesem Zeitraum.'; el.appendChild(p); return; }
  const W = Math.max(el.clientWidth, 220), H = 180;
  const y = d3.scaleLinear().domain([0, d3.max(rows, (r) => r[field]) || 1]).nice().range([H - 26, 8]);
  const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', label);
  const yAxis = svg.append('g').call(d3.axisLeft(y).ticks(4).tickFormat(fmt).tickSize(0));
  let ml = 0; yAxis.selectAll('text').each(function () { ml = Math.max(ml, this.getComputedTextLength()); });
  ml = Math.ceil(ml) + 10;
  yAxis.attr('transform', `translate(${ml},0)`).select('.domain').remove();
  const x = d3.scaleUtc().domain(d3.extent(rows, (r) => r.date)).range([ml + 4, W - 8]);
  svg.insert('g', ':first-child').selectAll('line').data(y.ticks(4)).join('line')
    .attr('x1', ml).attr('x2', W - 4).attr('y1', (v) => y(v)).attr('y2', (v) => y(v)).style('stroke', 'var(--cds-chart-grid)');
  svg.append('g').attr('transform', `translate(0,${H - 26})`)
    .call(d3.axisBottom(x).ticks(Math.max(2, Math.floor((W - ml) / 70))).tickSize(0).tickPadding(8).tickFormat(vaFmt.day))
    .select('.domain').style('stroke', 'var(--cds-chart-axis)');
  svg.append('path').datum(rows).attr('d', d3.line().x((r) => x(r.date)).y((r) => y(r[field])))
    .style('fill', 'none').style('stroke', color).style('stroke-width', 2);
  const dot = svg.append('circle').attr('r', 4).style('fill', color).style('display', 'none');
  const tip = document.createElement('div'); tip.className = 'va-tip'; tip.hidden = true; el.appendChild(tip);
  const bis = d3.bisector((r) => r.date).center;
  svg.append('rect').attr('x', ml).attr('width', W - ml).attr('height', H).style('fill', 'transparent')
    .on('pointerenter pointermove', (ev) => {
      const [mx] = d3.pointer(ev);
      const r = rows[bis(rows, x.invert(mx))];
      if (!r) return;
      dot.style('display', null).attr('cx', x(r.date)).attr('cy', y(r[field]));
      tip.replaceChildren();
      const a = document.createElement('div'); a.textContent = vaFmt.dayLong(r.date);
      const b = document.createElement('div'); b.textContent = fmt(r[field]);
      tip.append(a, b); tip.hidden = false;
      const tw = tip.offsetWidth;
      tip.style.left = Math.min(Math.max(0, x(r.date) - tw / 2), W - tw) + 'px';
      tip.style.top = Math.max(0, y(r[field]) - 52) + 'px';
    })
    .on('pointerleave', () => { tip.hidden = true; dot.style('display', 'none'); });
};
dash.draw('cpmLine', (el) => vaLine(el, 'cpm', (v) => vaFmt.eur(v), vaColor(0), 'Kosten für 1.000 Anzeigen-Aufrufe pro Tag'));
dash.draw('ctrLine', (el) => vaLine(el, 'ctr', (v) => vaFmt.pct(v), vaColor(0), 'Klickrate pro Tag'));

dash.draw('funnel', (el) => {
  const d = dash.data('funnel');
  if (d.status === 'loading') { el.replaceChildren(); el.classList.add('dash-skeleton'); return; }
  el.classList.remove('dash-skeleton');
  if (d.status !== 'ok') { const p = document.createElement('div'); p.className = 'va-err'; p.textContent = d.status === 'error' ? 'Der Weg zum Kauf konnte nicht geladen werden.' : ''; el.replaceChildren(p); return; }
  const rows = d.data || [];
  const worst = d3.min(rows.slice(1), (r) => (r.rate_prev == null ? 101 : r.rate_prev));
  el.replaceChildren(...rows.map((r, i) => {
    const row = document.createElement('div'); row.className = 'va-frow';
    const lab = document.createElement('div'); lab.textContent = r.step;
    const wrap = document.createElement('div'); wrap.className = 'va-fbar-wrap';
    const track = document.createElement('div'); track.className = 'va-ftrack';
    const bar = document.createElement('div'); bar.className = 'va-fbar';
    const share = i === 0 ? 1 : Math.max(0.02, (r.rate_prev || 0) / 100);
    bar.style.width = `${share * 100}%`; track.append(bar);
    bar.style.background = (i > 0 && r.rate_prev === worst) ? vaColor(2) : vaColor(0);
    const val = document.createElement('span'); val.className = 'va-fval';
    val.setAttribute('data-source', 'funnel'); val.setAttribute('data-field', 'count'); val.setAttribute('data-row', String(i));
    val.textContent = vaFmt.int(r.count || 0);
    wrap.append(track, val);
    if (r.rate_prev != null) {
      const rate = document.createElement('span'); rate.className = 'va-frate';
      rate.setAttribute('data-source', 'funnel'); rate.setAttribute('data-field', 'rate_prev'); rate.setAttribute('data-row', String(i));
      rate.textContent = vaFmt.pct(r.rate_prev);
      wrap.append(rate);
    } else { wrap.append(document.createElement('span')); }
    row.append(lab, wrap);
    return row;
  }));
});

window.vaRows = (tbody, source, nameField, subField, failText) => {
  const d = dash.data(source);
  const table = tbody.closest('table');
  if (d.status === 'loading') { tbody.replaceChildren(); if (table) table.classList.add('dash-skeleton'); return; }
  if (table) table.classList.remove('dash-skeleton');
  const mkRow = (text) => { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 11; td.className = 'va-err'; td.textContent = text; tr.appendChild(td); return tr; };
  if (d.status !== 'ok') { tbody.replaceChildren(mkRow(d.status === 'error' ? failText : '—')); return; }
  if (!d.data.length) { tbody.replaceChildren(mkRow('Keine Daten in diesem Zeitraum.')); return; }
  const cols = ['spend', 'impressions', 'link_clicks', 'ctr', 'cpc', 'purchases', 'revenue', 'roas', 'cost_per_purchase', 'frequency'];
  const keyField = source === 'ads' ? 'ad_id' : 'campaign_id';
  tbody.replaceChildren(...d.data.map((r) => {
    const tr = document.createElement('tr');
    tr.setAttribute('data-key', encodeURIComponent(r[keyField]));
    const first = document.createElement('td');
    first.textContent = r[nameField] || '—';
    if (subField && r[subField]) { const s = document.createElement('span'); s.className = 'va-sub2'; s.textContent = r[subField]; first.appendChild(s); }
    tr.appendChild(first);
    cols.forEach((c) => {
      const td = document.createElement('td');
      const v = r[c];
      td.textContent = (v == null) ? '—' : vaField[c](v);
      if (c === 'roas' && v != null && r.spend > 0) {
        const md = dash.data('metrics'); const be = md.status === 'ok' ? (md.data.find((x) => x.key === 'breakeven_roas') || {}).now : null;
        if ((r.purchases || 0) < 5) { td.className = 'va-dim'; td.title = 'Weniger als 5 Käufe: noch Zufall'; }
        else if (be != null) td.className = v >= be ? 'va-good' : 'va-bad';
      }
      if (c === 'frequency' && v == null) td.title = 'Meta liefert die Frequenz hier nicht';
      tr.appendChild(td);
    });
    return tr;
  }));
};
dash.draw('campaignRows', (tb) => vaRows(tb, 'campaigns', 'campaign', null, 'Die Kampagnen konnten nicht geladen werden.'));
dash.draw('adRows', (tb) => vaRows(tb, 'ads', 'ad', 'adset', 'Die Anzeigen konnten nicht geladen werden.'));

// Background sky: twinkling stars, eroded nebula dust, two quiet black holes, rare shooting stars.
dash.draw('cosmos', {
  mount(el) {
    const S = { el: el, ctx: el.getContext('2d'), w: 0, h: 0, dpr: 1, stars: [], dust: [], holes: [], meteors: [], nextMeteor: 0, raf: 0, last: 0, t: 0, checked: 0 };
    S.still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    let seed = 20261210;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    S.build = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return false;
      S.w = w; S.h = h; S.dpr = Math.min(window.devicePixelRatio || 1, 2);
      el.width = Math.round(w * S.dpr); el.height = Math.round(h * S.dpr);
      S.ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
      seed = 20261210;
      const n = Math.min(1100, Math.round((w * h) / 2600));
      S.stars = Array.from({ length: n }, () => {
        const big = rnd() < 0.02;
        return { x: rnd() * w, y: rnd() * h, r: big ? 1.1 + rnd() * 0.6 : 0.45 + Math.pow(rnd(), 3) * 0.9,
          a: big ? 0.9 : 0.3 + rnd() * 0.55, sp: 0.4 + rnd() * 1.6, ph: rnd() * 6.283, blue: rnd() < 0.3, big: big };
      });
      S.dust = Array.from({ length: 6 }, (_, i) => ({ x: rnd() * w, y: rnd() * h, r: 180 + rnd() * 380, vx: (rnd() - 0.5) * 3, vy: (rnd() - 0.5) * 2,
        c: i % 3 === 0 ? '120,90,255' : (i % 3 === 1 ? '77,163,255' : '255,140,90'), a: 0.04 + rnd() * 0.03, holes: 3 + Math.floor(rnd() * 3), seed: rnd() * 1000 }));
      S.holes = [
        { x: w * 0.86, y: Math.min(h * 0.12, 260), r: Math.max(14, Math.min(26, w / 55)), tilt: -0.35, spin: 0.05 },
        { x: w * 0.08, y: h * 0.58, r: Math.max(9, Math.min(16, w / 90)), tilt: 0.5, spin: -0.035 }
      ];
      return true;
    };
    S.drawDust = (d) => {
      const ctx = S.ctx;
      const g = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r);
      g.addColorStop(0, `rgba(${d.c},${d.a})`); g.addColorStop(0.55, `rgba(${d.c},${d.a * 0.45})`); g.addColorStop(1, `rgba(${d.c},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 6.283); ctx.fill();
      // erosion: soft dark bites taken out of the cloud
      ctx.save(); ctx.globalCompositeOperation = 'destination-out';
      for (let k = 0; k < d.holes; k++) {
        const ang = d.seed + k * 2.1, dist = d.r * (0.25 + ((k * 37 + d.seed) % 10) / 22);
        const ex = d.x + Math.cos(ang) * dist, ey = d.y + Math.sin(ang) * dist, er = d.r * (0.22 + (k % 3) * 0.08);
        const e = ctx.createRadialGradient(ex, ey, 0, ex, ey, er);
        e.addColorStop(0, 'rgba(0,0,0,0.55)'); e.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = e; ctx.beginPath(); ctx.arc(ex, ey, er, 0, 6.283); ctx.fill();
      }
      ctx.restore();
    };
    S.drawHole = (b, t) => {
      const ctx = S.ctx, r = b.r;
      const pulse = 1 + 0.06 * Math.sin(t * 0.6 + b.x);
      // faint halo, then the lensed photon ring
      const halo = ctx.createRadialGradient(b.x, b.y, r, b.x, b.y, r * 5);
      halo.addColorStop(0, 'rgba(255,170,110,0.10)'); halo.addColorStop(0.4, 'rgba(140,120,255,0.035)'); halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(b.x, b.y, r * 5, 0, 6.283); ctx.fill();
      const ring = ctx.createRadialGradient(b.x, b.y, r * 0.95, b.x, b.y, r * 1.75 * pulse);
      ring.addColorStop(0, 'rgba(255,214,170,0.55)'); ring.addColorStop(0.18, 'rgba(255,170,100,0.28)'); ring.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(b.x, b.y, r * 1.75 * pulse, 0, 6.283); ctx.fill();
      // disk behind the hole (back half)
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.tilt);
      const disk = (from, to) => {
        for (let i = 0; i < 4; i++) {
          ctx.beginPath(); ctx.ellipse(0, 0, r * (1.5 + i * 0.32), r * (0.2 + i * 0.05), 0, from, to);
          ctx.strokeStyle = `rgba(255,${215 - i * 25},${170 - i * 30},${0.32 - i * 0.07})`; ctx.lineWidth = 1.3 - i * 0.2; ctx.stroke();
        }
        const a = t * b.spin;
        ctx.beginPath(); ctx.ellipse(0, 0, r * 1.75, r * 0.26, 0, Math.max(from, a % 6.283), Math.max(from, a % 6.283) + 0.7);
        ctx.strokeStyle = 'rgba(255,240,220,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
      };
      disk(Math.PI, 2 * Math.PI);
      ctx.restore();
      // event horizon
      const core = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, r * 1.02);
      core.addColorStop(0, 'rgba(0,0,0,1)'); core.addColorStop(0.9, 'rgba(0,0,0,1)'); core.addColorStop(1, 'rgba(0,0,0,0.6)');
      ctx.fillStyle = core; ctx.beginPath(); ctx.arc(b.x, b.y, r * 1.02, 0, 6.283); ctx.fill();
      // disk in front (front half)
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.tilt); disk(0, Math.PI); ctx.restore();
    };
    S.spawnMeteor = () => {
      const dir = rnd() < 0.5 ? 1 : -1, ang = (0.35 + rnd() * 0.3);
      S.meteors.push({ x: S.w * (0.15 + rnd() * 0.7), y: rnd() * S.h * 0.5, vx: dir * Math.cos(ang) * (520 + rnd() * 380), vy: Math.sin(ang) * (520 + rnd() * 380),
        len: 90 + rnd() * 140, life: 0, max: 0.7 + rnd() * 0.6 });
    };
    S.frame = (now) => {
      S.raf = requestAnimationFrame(S.frame);
      if (document.hidden) { S.last = now; return; }
      if (now - S.last < 33) return;
      const dt = Math.min(0.1, (now - S.last) / 1000 || 0); S.last = now; S.t += dt;
      if (now - S.checked > 1000) { S.checked = now; if (el.clientWidth !== S.w || el.clientHeight !== S.h) S.build(); }
      S.paint(dt);
    };
    S.paint = (dt) => {
      const ctx = S.ctx, t = S.t;
      if (!S.w) return;
      ctx.clearRect(0, 0, S.w, S.h);
      S.dust.forEach((d) => { d.x += d.vx * dt; d.y += d.vy * dt; S.drawDust(d); });
      S.stars.forEach((s) => {
        const tw = S.still ? 1 : 0.65 + 0.35 * Math.sin(t * s.sp + s.ph);
        ctx.globalAlpha = s.a * tw;
        ctx.fillStyle = s.blue ? '#cfe6ff' : '#ffffff';
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
        if (s.big) {
          ctx.globalAlpha = 0.18 * tw; ctx.fillRect(s.x - s.r * 4, s.y - 0.25, s.r * 8, 0.5); ctx.fillRect(s.x - 0.25, s.y - s.r * 4, 0.5, s.r * 8);
        }
      });
      ctx.globalAlpha = 1;
      S.holes.forEach((b) => S.drawHole(b, t));
      if (!S.still) {
        if (t > S.nextMeteor) { S.spawnMeteor(); S.nextMeteor = t + 6 + rnd() * 10; }
        S.meteors = S.meteors.filter((m) => m.life < m.max);
        S.meteors.forEach((m) => {
          m.life += dt; m.x += m.vx * dt; m.y += m.vy * dt;
          const sp = Math.hypot(m.vx, m.vy), ux = m.vx / sp, uy = m.vy / sp;
          const fade = Math.sin(Math.PI * Math.min(1, m.life / m.max));
          const g = ctx.createLinearGradient(m.x, m.y, m.x - ux * m.len, m.y - uy * m.len);
          g.addColorStop(0, `rgba(255,255,255,${0.75 * fade})`); g.addColorStop(1, 'rgba(160,200,255,0)');
          ctx.strokeStyle = g; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - ux * m.len, m.y - uy * m.len); ctx.stroke();
        });
      }
    };
    S.build();
    if (S.still) S.paint(0); else { S.nextMeteor = 2.5; S.raf = requestAnimationFrame(S.frame); }
    return S;
  },
  update(el, S) {
    if (el.clientWidth !== S.w || el.clientHeight !== S.h) { if (S.build() && S.still) S.paint(0); }
  },
  unmount(el, S) { if (S && S.raf) cancelAnimationFrame(S.raf); }
});

dash.draw('productRows', (tb) => {
  const d = dash.data('shop_products');
  const table = tb.closest('table');
  if (d.status === 'loading') { tb.replaceChildren(); if (table) table.classList.add('dash-skeleton'); return; }
  if (table) table.classList.remove('dash-skeleton');
  const mkRow = (text) => { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 4; td.className = 'va-err'; td.textContent = text; tr.appendChild(td); return tr; };
  if (d.status !== 'ok') { tb.replaceChildren(mkRow(d.status === 'error' ? 'Die Produkte konnten nicht geladen werden.' : '—')); return; }
  const rows = d.data.filter((r) => r.product_title);
  if (!rows.length) { tb.replaceChildren(mkRow('Keine Verkäufe in diesem Zeitraum.')); return; }
  tb.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    const first = document.createElement('td'); first.textContent = r.product_title; tr.appendChild(first);
    ['total_sales', 'net_sales', 'orders'].forEach((c) => {
      const td = document.createElement('td');
      td.textContent = r[c] == null ? '—' : vaField[c](r[c]);
      tr.appendChild(td);
    });
    return tr;
  }));
});
