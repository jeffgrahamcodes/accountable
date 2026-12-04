/* Shared by the three mockups: one consistent book of sample data, the money
   and date formats, Lucide icons, the sidebar, and the two SVG charts.
   Today is Thursday, December 3, 2026, around 3 PM. All names are made up. */
(function () {
  'use strict';

  // ---------- Formats (spec: Money and DateText) ----------
  const money = n => '$' + n.toLocaleString('en-US');
  const moneyShort = n => {
    if (n >= 1e6) return '$' + +(n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + +(n / 1e3).toFixed(1) + 'k';
    return '$' + n;
  };
  const pct = (a, b) => Math.round((a / b) * 100) + '%';

  const STAGES = {
    new: 'New', qualified: 'Qualified', proposal: 'Proposal',
    negotiation: 'Negotiation', won: 'Won', lost: 'Lost',
  };

  // ---------- Dashboard figures ----------
  const today = { long: 'Thursday, December 3', overdue: 8, due: 12 };

  // Last 12 months: this month and the 11 before it. December is 3 days in.
  const monthly = [
    { m: 'Jan', y: 2026, revenue: 198500, won: 6, lost: 4 },
    { m: 'Feb', y: 2026, revenue: 176000, won: 5, lost: 5 },
    { m: 'Mar', y: 2026, revenue: 241500, won: 7, lost: 3 },
    { m: 'Apr', y: 2026, revenue: 214000, won: 6, lost: 4 },
    { m: 'May', y: 2026, revenue: 262500, won: 7, lost: 4 },
    { m: 'Jun', y: 2026, revenue: 289000, won: 8, lost: 3 },
    { m: 'Jul', y: 2026, revenue: 251500, won: 7, lost: 4 },
    { m: 'Aug', y: 2026, revenue: 305000, won: 8, lost: 4 },
    { m: 'Sep', y: 2026, revenue: 338500, won: 9, lost: 4 },
    { m: 'Oct', y: 2026, revenue: 372000, won: 10, lost: 3 },
    { m: 'Nov', y: 2026, revenue: 356500, won: 9, lost: 5 },
    { m: 'Dec', y: 2026, revenue: 87500, won: 3, lost: 2 },
  ];

  // Value at each open stage now (reading (a): the pipeline visual).
  const open = [
    { key: 'new', count: 20, value: 742500, expected: 76150 },
    { key: 'qualified', count: 18, value: 688000, expected: 169500 },
    { key: 'proposal', count: 17, value: 701500, expected: 352750 },
    { key: 'negotiation', count: 15, value: 596000, expected: 441900 },
  ];
  const openTotal = { count: 70, value: 2728000, expected: 1040300 };

  // Deals that reached each stage: open deals plus deals closed in the last
  // 12 months (decision 2). 85 won and 45 lost, lost from every stage.
  const funnel = [
    { key: 'new', count: 200, value: 7414500 },
    { key: 'qualified', count: 172, value: 6436000 },
    { key: 'proposal', count: 140, value: 5250000 },
    { key: 'negotiation', count: 110, value: 4061500 },
    { key: 'won', count: 85, value: 3092500 },
  ];

  const figures = [
    { key: 'open', label: 'Open pipeline', value: money(2728000), sub: '70 open deals' },
    { key: 'expected', label: 'Expected revenue', value: money(1040300), sub: 'Value times probability' },
    { key: 'won', label: 'Won this month', value: money(87500), sub: '3 deals' },
    { key: 'rate', label: 'Win rate', value: '65%', sub: '85 of 130 closed, last 12 months' },
  ];

  // ---------- Follow-ups: overdue, today, next 7 days; oldest first ----------
  const followUps = {
    overdue: [
      { text: 'Send revised pricing for a 3-year term', rec: 'Harbor Point: annual subscription', date: 'Nov 20' },
      { text: 'Check in after their budget meeting', rec: 'Priya Raman', contact: true, date: 'Nov 23' },
      { text: 'Chase the signed order form', rec: 'Fernwood Dental: seat expansion', date: 'Nov 24' },
      { text: 'Book the security review with their IT lead', rec: 'Calder Freight: annual subscription', date: 'Nov 25' },
      { text: 'Share the implementation timeline', rec: 'Northgate Clinics: annual subscription', date: 'Nov 27' },
      { text: 'Send a logistics case study', rec: 'Dana Ruiz', contact: true, date: 'Nov 30' },
      { text: 'Confirm their decision date', rec: 'Brightwater: annual subscription', date: 'Dec 1' },
      { text: 'Reply about SSO pricing', rec: 'Marcus Bell', contact: true, date: 'Dec 2' },
    ],
    today: [
      { text: 'Send discovery notes and next steps', rec: 'Oakline Builders: annual subscription', date: 'Today' },
      { text: 'Send the kickoff agenda', rec: 'Silverleaf Hotels: annual subscription', date: 'Today' },
    ],
    next: [
      { text: 'Follow up on demo feedback', rec: 'Tessa Okafor', contact: true, date: 'Dec 4' },
      { text: 'Send contract redlines back', rec: 'Kestrel: annual subscription', date: 'Dec 4' },
      { text: 'Intro call with their new finance lead', rec: 'Alan Pierce', contact: true, date: 'Dec 7' },
      { text: 'Confirm the seat count', rec: 'Brookline Physio: seat expansion', date: 'Dec 7' },
      { text: 'Check on their legal review', rec: 'Redstone Supply: annual subscription', date: 'Dec 8' },
      { text: 'Send the onboarding checklist', rec: 'Maple & Rowe: implementation', date: 'Dec 8' },
      { text: 'Schedule a technical deep dive', rec: 'Ivy Cho', contact: true, date: 'Dec 9' },
      { text: 'Share the ROI summary with their CFO', rec: 'Bluewater Retail: annual subscription', date: 'Dec 9' },
      { text: 'Ask for a referral after go-live', rec: 'Lena Martins', contact: true, date: 'Dec 10' },
      { text: 'Answer their proposal questions', rec: 'Pinecrest Academy: annual subscription', date: 'Dec 10' },
    ],
  };

  // ---------- Recent activity: the 10 newest timeline entries ----------
  const recent = [
    { kind: 'stage', from: 'proposal', to: 'negotiation', rec: 'Harbor Point: annual subscription', when: 'Today, 2:10 PM' },
    { kind: 'call', text: 'Walked through pricing tiers with procurement', rec: 'Calder Freight: annual subscription', when: 'Today, 11:45 AM' },
    { kind: 'email', text: 'Sent the order form for signature', rec: 'Fernwood Dental: seat expansion', when: 'Today, 10:30 AM' },
    { kind: 'stage', from: 'negotiation', to: 'won', rec: 'Kestrel: implementation', when: 'Today, 9:15 AM' },
    { kind: 'note', text: 'Budget approved for Q1, waiting on legal', rec: 'Priya Raman', contact: true, when: 'Yesterday, 4:15 PM' },
    { kind: 'call', text: 'Discovery call: 40 staff across 3 sites', rec: 'Northgate Clinics: annual subscription', when: 'Yesterday, 2:00 PM' },
    { kind: 'stage', from: 'new', to: 'qualified', rec: 'Oakline Builders: annual subscription', when: 'Yesterday, 11:20 AM' },
    { kind: 'email', text: 'Sent answers to the security questionnaire', rec: 'Brightwater: annual subscription', when: 'Dec 1, 3:40 PM' },
    { kind: 'stage', from: 'qualified', to: 'lost', rec: 'Redstone Supply: implementation', when: 'Dec 1, 10:05 AM' },
    { kind: 'call', text: 'Demo for the operations team', rec: 'Marcus Bell', contact: true, when: 'Nov 30, 1:30 PM' },
  ];

  // ---------- The board: top of each column, in position order ----------
  const card = (name, org, value, prob, close, who, late) => ({ name, org, value, prob, close, who, late: !!late });
  const board = [
    {
      key: 'new', count: 20, value: 742500, expected: 76150, cards: [
        card('Ironbridge: annual subscription', 'Ironbridge Engineering', 42000, 10, 'Feb 26, 2027', 'RS'),
        card('Wren Street Bakery: annual subscription', 'Wren Street Bakery', 8500, 10, 'Jan 29, 2027', 'AL'),
        card('Larkspur Wealth: annual subscription', 'Larkspur Wealth Advisors', 36000, 10, 'Mar 12, 2027', 'TN'),
        card('Orchard Hill: implementation', 'Orchard Hill Grocers', 18500, 10, 'Feb 5, 2027', 'MK'),
        card('Saltmarsh Brewing: annual subscription', 'Saltmarsh Brewing', 24000, 15, 'Jan 22, 2027', 'JD'),
        card('Fairmont Valley: annual subscription', 'Fairmont Valley Schools', 64500, 10, 'Mar 31, 2027', ''),
        card('Cedar & Stone: annual subscription', 'Cedar & Stone Landscaping', 12000, 10, 'Dec 21', 'PO'),
        card('Brookline Physio: seat expansion', 'Brookline Physio', 9500, 10, 'Jan 14, 2027', 'EV'),
      ],
    },
    {
      key: 'qualified', count: 18, value: 688000, expected: 169500, cards: [
        card('Oakline Builders: annual subscription', 'Oakline Builders', 58000, 25, 'Jan 21, 2027', 'GH'),
        card('Tidewater Mutual: annual subscription', 'Tidewater Mutual', 72500, 25, 'Feb 11, 2027', 'SC'),
        card('Quarry Lane: implementation', 'Quarry Lane Architects', 16000, 25, 'Nov 27', 'BW', true),
        card('Elmwood: annual subscription', 'Elmwood Senior Living', 45500, 30, 'Jan 8, 2027', 'RP'),
        card('Thornbury Legal: annual subscription', 'Thornbury Legal', 31000, 25, 'Dec 30', 'HM'),
        card('Westfield Tool: annual subscription', 'Westfield Tool & Die', 27500, 25, 'Feb 18, 2027', 'KA'),
        card('Juniper Learning: seat expansion', 'Juniper Learning Trust', 14500, 25, 'Jan 27, 2027', 'AP'),
      ],
    },
    {
      key: 'proposal', count: 17, value: 701500, expected: 352750, cards: [
        card('Calder Freight: annual subscription', 'Calder Freight', 96000, 50, 'Dec 22', 'PR'),
        card('Northgate Clinics: annual subscription', 'Northgate Clinics', 81500, 50, 'Jan 15, 2027', 'IC'),
        card('Riverbend Hospice: annual subscription', 'Riverbend Hospice', 22000, 50, 'Nov 24', 'LM', true),
        card('Pinecrest Academy: annual subscription', 'Pinecrest Academy', 38500, 50, 'Dec 17', 'TO'),
        card('Granite Bay: annual subscription', 'Granite Bay Insurance', 67000, 55, 'Jan 6, 2027', 'DF'),
        card('Alder Health: implementation', 'Alder Health Partners', 28500, 50, 'Dec 11', 'NB'),
        card('Halcyon Hotels: seat expansion', 'Halcyon Hotel Group', 19000, 50, 'Feb 3, 2027', 'CW'),
      ],
    },
    {
      key: 'negotiation', count: 15, value: 596000, expected: 441900, cards: [
        card('Harbor Point: annual subscription', 'Harbor Point Logistics', 124000, 75, 'Dec 18', 'DR'),
        card('Brightwater: annual subscription', 'Brightwater Credit Union', 88500, 75, 'Dec 15', 'MB'),
        card('Fernwood Dental: seat expansion', 'Fernwood Dental', 12500, 80, 'Nov 30', 'SK', true),
        card('Kestrel: annual subscription', 'Kestrel Manufacturing', 74000, 75, 'Dec 11', 'JL'),
        card('Redstone Supply: annual subscription', 'Redstone Supply Co.', 41000, 75, 'Nov 25', 'AR', true),
        card('Copperline: annual subscription', 'Copperline Fabrication', 53500, 75, 'Jan 12, 2027', 'VH'),
        card('Bluewater Retail: annual subscription', 'Bluewater Retail Group', 47000, 70, 'Dec 23', 'OS'),
      ],
    },
    {
      key: 'won', closed: true, count: 11, value: 398000, cards: [
        card('Kestrel: implementation', 'Kestrel Manufacturing', 34500, 100, 'Dec 3', 'JL'),
        card('Maple & Rowe: implementation', 'Maple & Rowe Accounting', 16000, 100, 'Dec 2', 'EF'),
        card('Lakeside Food Network: annual subscription', 'Lakeside Food Network', 37000, 100, 'Dec 1', 'GT'),
        card('Silverleaf Hotels: annual subscription', 'Silverleaf Hotels', 61000, 100, 'Nov 27', 'NP'),
        card('Meridian Freight: annual subscription', 'Meridian Freightways', 78500, 100, 'Nov 20', 'CL'),
        card('Ashford Precision: seat expansion', 'Ashford Precision', 15500, 100, 'Nov 18', 'WB'),
      ],
    },
    {
      key: 'lost', closed: true, count: 6, value: 187500, cards: [
        card('Redstone Supply: implementation', 'Redstone Supply Co.', 19500, 0, 'Dec 1', 'AR'),
        card('Cobalt Dental Group: annual subscription', 'Cobalt Dental Group', 42000, 0, 'Nov 25', 'YM'),
        card('Hartwell Transport: annual subscription', 'Hartwell Transport', 55000, 0, 'Nov 19', 'FD'),
        card('Fairmont Valley: training', 'Fairmont Valley Schools', 8000, 0, 'Nov 12', 'KS'),
        card('Bayview Retail: annual subscription', 'Bayview Retail', 33500, 0, 'Nov 9', 'HJ'),
        card('Glenmore Clinics: implementation', 'Glenmore Clinics', 29500, 0, 'Nov 6', 'RT'),
      ],
    },
  ];

  // ---------- Icons (Lucide paths) ----------
  const ICONS = {
    dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    building: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    briefcase: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
    kanban: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 7v7"/><path d="M12 7v4"/><path d="M16 7v9"/>',
    call: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    email: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    note: '<path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"/><path d="M15 3v6h6"/>',
    stage: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  };
  const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

  // The mark: three narrowing bars in the brand's first three colors.
  const logo = (size = 28) => `<svg width="${size}" height="${size}" viewBox="0 0 28 28" aria-hidden="true">
    <rect x="2" y="4" width="24" height="5" rx="2.5" fill="#06D6A0"/>
    <rect x="2" y="11.5" width="18" height="5" rx="2.5" fill="#FFC145"/>
    <rect x="2" y="19" width="11" height="5" rx="2.5" fill="#F78C6B"/></svg>`;

  // ---------- Shell ----------
  function sidebar(sel, active, links = {}) {
    const items = [
      ['dashboard', 'Dashboard', 'dashboard'], ['organizations', 'Organizations', 'building'],
      ['contacts', 'Contacts', 'users'], ['deals', 'Deals', 'briefcase'], ['pipeline', 'Pipeline', 'kanban'],
    ];
    document.querySelector(sel).innerHTML = `<div class="side-inner">
      <div class="brand">${logo()}<span class="brand-name">Accountable</span></div>
      <p class="tagline">Customers, deals and <span style="white-space:nowrap">follow-ups</span> in one place</p>
      <nav aria-label="Sections">
        <div class="nav-group">Sales</div>
        ${items.map(([k, label, ic]) => `<a class="nav-item${k === active ? ' active' : ''}" href="${links[k] || '#'}"${k === active ? ' aria-current="page"' : ''}>${icon(ic)}<span>${label}</span></a>`).join('')}
      </nav></div>`;
  }

  // ---------- Small renderers ----------
  const recLink = (item, withWord = true) => {
    const word = item.contact ? 'with' : 'on';
    return `${withWord ? word + ' ' : ''}<a class="rec" href="#">${item.rec}</a>`;
  };
  const stageMove = (from, to) =>
    `<span class="move">Moved from <span class="st"><i class="dot ${from}"></i>${STAGES[from]}</span> to <span class="st"><i class="dot ${to}"></i>${STAGES[to]}</span></span>`;
  const kindLabel = { call: 'Call', email: 'Email', note: 'Note', stage: 'Stage change' };

  // ---------- Charts ----------
  const r1 = n => Math.round(n * 10) / 10;

  function attachTip(el, svg, points, html) {
    const tip = document.createElement('div');
    tip.className = 'tip';
    el.appendChild(tip);
    const cross = svg.querySelector('.cross');
    const fpt = svg.querySelector('.focus-pt');
    svg.querySelectorAll('.hit').forEach(h => {
      const i = +h.dataset.i;
      h.addEventListener('mouseenter', () => {
        const p = points[i];
        tip.innerHTML = html(i);
        tip.style.opacity = 1;
        const tw = tip.offsetWidth;
        let left = p.x - tw / 2;
        left = Math.max(0, Math.min(left, el.clientWidth - tw));
        tip.style.left = left + 'px';
        tip.style.top = (p.y - tip.offsetHeight - 14) + 'px';
        if (cross) { cross.setAttribute('x1', p.x); cross.setAttribute('x2', p.x); cross.style.opacity = 1; }
        if (fpt) { fpt.setAttribute('cx', p.x); fpt.setAttribute('cy', p.y); fpt.style.opacity = 1; }
      });
      h.addEventListener('mouseleave', () => {
        tip.style.opacity = 0;
        if (cross) cross.style.opacity = 0;
        if (fpt) fpt.style.opacity = 0;
      });
    });
  }

  /* Revenue won per month. Options: height, fill, dots ('all' | 'none'),
     xEvery (label every nth month), labelMax, ticks. December is drawn dashed
     because the month is only 3 days old. */
  function lineChart(el, o = {}) {
    const W = el.clientWidth, H = o.height || el.clientHeight;
    const m = { t: 22, r: 12, b: 28, l: 46 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const ticks = o.ticks || [0, 100000, 200000, 300000, 400000];
    const max = ticks[ticks.length - 1];
    const x = i => r1(m.l + 8 + (pw - 16) * i / 11);
    const y = v => r1(m.t + ph - ph * v / max);
    const pts = monthly.map((d, i) => ({ x: x(i), y: y(d.revenue) }));
    let s = '';
    ticks.forEach(t => {
      s += `<line class="${t === 0 ? 'base' : 'gl'}" x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}"/>`;
      s += `<text class="axis" x="${m.l - 10}" y="${y(t) + 4}" text-anchor="end">${t ? moneyShort(t) : '$0'}</text>`;
    });
    monthly.forEach((d, i) => {
      if ((11 - i) % (o.xEvery || 1) === 0) s += `<text class="axis" x="${x(i)}" y="${H - 6}" text-anchor="middle">${d.m}</text>`;
    });
    const path = pts.slice(0, 11).map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ');
    if (o.fill) s += `<path class="area" d="${path} L${pts[11].x},${pts[11].y} L${pts[11].x},${y(0)} L${pts[0].x},${y(0)} Z"/>`;
    s += `<line class="cross" x1="0" x2="0" y1="${m.t}" y2="${y(0)}"/>`;
    s += `<path class="line" d="${path}"/>`;
    s += `<path class="line partial" d="M${pts[10].x},${pts[10].y} L${pts[11].x},${pts[11].y}"/>`;
    if (o.dots === 'all') pts.forEach(p => { s += `<circle class="pt" cx="${p.x}" cy="${p.y}" r="4"/>`; });
    else { [9, 11].forEach(i => { s += `<circle class="pt" cx="${pts[i].x}" cy="${pts[i].y}" r="4.5"/>`; }); }
    if (o.labelMax !== false) {
      s += `<text class="val" x="${pts[9].x}" y="${pts[9].y - 12}" text-anchor="middle">${money(372000)}</text>`;
      s += `<text class="val-muted" x="${pts[11].x - 10}" y="${pts[11].y + 20}" text-anchor="end">${money(87500)} so far</text>`;
    }
    s += `<circle class="pt focus-pt" cx="0" cy="0" r="5.5"/>`;
    const band = (pw - 16) / 11;
    monthly.forEach((d, i) => { s += `<rect class="hit" data-i="${i}" x="${x(i) - band / 2}" y="${m.t}" width="${band}" height="${ph}"/>`; });
    el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Revenue won per month, last 12 months">${s}</svg>`;
    attachTip(el, el.querySelector('svg'), pts, i => {
      const d = monthly[i];
      return `<b>${d.m} ${d.y}${i === 11 ? ', so far' : ''}</b><span class="mono">${money(d.revenue)}</span> won, ${d.won} deals`;
    });
  }

  /* Deals won and lost per month, side by side. Options: height, barW, xEvery. */
  function barChart(el, o = {}) {
    const W = el.clientWidth, H = o.height || el.clientHeight;
    const m = { t: 10, r: 4, b: 28, l: 28 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const ticks = o.ticks || [0, 4, 8, 12];
    const max = ticks[ticks.length - 1];
    const y = v => r1(m.t + ph - ph * v / max);
    const band = pw / 12;
    const bw = Math.min(o.barW || 10, (band - 6) / 2);
    const bar = (x, v, cls) => {
      if (!v) return '';
      const top = y(v), base = y(0), r = Math.min(4, bw / 2, base - top);
      return `<path class="${cls}" d="M${r1(x)},${base} V${r1(top + r)} Q${r1(x)},${top} ${r1(x + r)},${top} H${r1(x + bw - r)} Q${r1(x + bw)},${top} ${r1(x + bw)},${r1(top + r)} V${base} Z"/>`;
    };
    let s = '';
    ticks.forEach(t => {
      s += `<line class="${t === 0 ? 'base' : 'gl'}" x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}"/>`;
      s += `<text class="axis" x="${m.l - 8}" y="${y(t) + 4}" text-anchor="end">${t}</text>`;
    });
    const pts = [];
    monthly.forEach((d, i) => {
      const cx = m.l + band * (i + 0.5);
      s += bar(cx - 1 - bw, d.won, 'bar-won') + bar(cx + 1, d.lost, 'bar-lost');
      if ((11 - i) % (o.xEvery || 1) === 0) s += `<text class="axis" x="${r1(cx)}" y="${H - 6}" text-anchor="middle">${d.m}</text>`;
      s += `<rect class="hit" data-i="${i}" x="${r1(cx - band / 2)}" y="${m.t}" width="${r1(band)}" height="${ph}"/>`;
      pts.push({ x: cx, y: y(Math.max(d.won, d.lost)) });
    });
    el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Deals won and lost per month, last 12 months">${s}</svg>`;
    attachTip(el, el.querySelector('svg'), pts, i => {
      const d = monthly[i];
      return `<b>${d.m} ${d.y}${i === 11 ? ', so far' : ''}</b><span class="mono">${d.won}</span> won, <span class="mono">${d.lost}</span> lost`;
    });
  }

  window.M = {
    money, moneyShort, pct, STAGES, today, monthly, open, openTotal, funnel, figures,
    followUps, recent, board, icon, logo, sidebar, recLink, stageMove, kindLabel,
    lineChart, barChart,
  };
})();
