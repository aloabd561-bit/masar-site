(() => {
  'use strict';
  if (matchMedia('(prefers-reduced-motion:reduce)').matches || !Element.prototype.animate) {
    // Same design, no movement: a projector PC with Windows animations off must not fall back to the old look.
    const dressStill = () => {
      const g = document.querySelectorAll('main .grid.auto-rows-fr'), h = document.querySelector('main .max-w-md.bg-gradient-to-br');
      document.body.dataset.view = location.hash.slice(1);
      if (!h || g.length < 2) return;
      h.classList.add('m-hero'); g[0].classList.add('m-stats'); g[1].classList.add('m-route');
    };
    document.body.classList.add('m-still');
    new MutationObserver(dressStill).observe(document.querySelector('#root'), { childList: true, subtree: true });
    return dressStill();
  }
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const NS = 'http://www.w3.org/2000/svg', root = $('#root'), body = document.body, OUT = 'cubic-bezier(.16,1,.3,1)';
  const el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); p.append(e); return e; };
  const clamp = (a, b, v) => Math.min(b, Math.max(a, v));
  body.classList.add('m-on');

  // The line lives outside React's tree, behind it, so the app never sees it.
  const svg = document.createElementNS(NS, 'svg'); svg.id = 'm-line'; svg.setAttribute('aria-hidden', 'true'); body.prepend(svg);
  const faint = el('g', { id: 'm-faint' }, svg), main = el('path', { id: 'm-main' }, svg), nodesG = el('g', { id: 'm-nodes' }, svg);
  const pulses = [0, 1, 2].map(() => el('circle', { class: 'm-pulse', r: 0 }, svg));
  const ring = document.createElement('div'); ring.id = 'm-ring'; body.append(ring);

  let W = 0, H = 0, total = 0, drawn = 0, samples = [], nodes = [], page = null, mode = '', sig = '';
  const tap = { x: innerWidth / 2, y: innerHeight / 3, t: 0 };
  addEventListener('click', e => {
    let { clientX: x, clientY: y } = e;
    if (!x && !y) { const r = e.target.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
    tap.x = x; tap.y = y; tap.t = performance.now();
  }, true);

  const rounded = (pts, R) => {
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], p = pts[i], b = pts[i + 1], la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), r = Math.min(R, la / 2, lb / 2);
      if (!r) continue;
      d += `L${p[0] - (p[0] - a[0]) / la * r} ${p[1] - (p[1] - a[1]) / la * r}Q${p[0]} ${p[1]} ${p[0] + (b[0] - p[0]) / lb * r} ${p[1] + (b[1] - p[1]) / lb * r}`;
    }
    const e = pts[pts.length - 1]; return d + `L${e[0]} ${e[1]}`;
  };
  // Layout position without transforms, so a tilting or entering card never bends the line.
  const box = e => { let x = 0, y = 0, n = e; while (n && n !== body) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; } return { l: x, t: y, w: e.offsetWidth, h: e.offsetHeight, r: x + e.offsetWidth, b: y + e.offsetHeight, cx: x + e.offsetWidth / 2, cy: y + e.offsetHeight / 2 }; };

  const hero = () => $('main .max-w-md.bg-gradient-to-br');
  const grids = () => $$('main .grid.auto-rows-fr');

  function layout(force) {
    const w = document.documentElement.clientWidth, h = Math.max(root.offsetHeight, innerHeight), s = [w, h, mode, page && page.childElementCount].join();
    if (s === sig && !force) return;
    sig = s; W = w; H = h; svg.setAttribute('width', W); svg.setAttribute('height', H);
    const small = W < 760; let T = small ? 4 : 7, pts = [], marks = [];
    faint.replaceChildren(); nodesG.replaceChildren(); nodes = [];
    const branch = (d, card) => { const p = el('path', { d, 'stroke-width': T * .55, pathLength: 1, 'stroke-dasharray': '1 2', 'stroke-dashoffset': 1 }, faint); p.card = card; return p; };

    if (mode === 'login') {
      T = small ? 6 : 12; const card = $('form')?.closest('.rounded-3xl') || $('form'); if (!card) return; const c = box(card), y = c.t + c.h * .42, sx = c.l - W * .07;
      pts = [[W + 20, c.b + 60], [c.r + (W - c.r) * .45, c.b + 60], [c.r + (W - c.r) * .45, y], [sx, y], [-20, y]];
      if (small) pts = [[W + 20, c.t - 11], [7, c.t - 11], [7, c.b + 10], [W + 20, c.b + 10]];
      else [-.34, -.17, .17, .34].forEach(o => { const ty = y + o * innerHeight; branch(`M${sx} ${y}C${sx * .55} ${y} ${sx * .6} ${ty} ${sx * .3} ${ty}L-20 ${ty}`); marks.push([sx * .3, ty, null, sx]); });
      if (!small) marks.push([sx * .3, y]);
    } else if (page) {
      const shell = page.firstElementChild || page, b = box(shell), x = small ? W - 5 : Math.min(b.r + 34, W - 16), y0 = b.t + 30;
      pts = [[W + 20, y0], [x, y0], [x, b.b + 16], [-20, b.b + 16]];
      if (small) pts = [[x, b.t - 10], [x, b.b]];
      const items = mode === 'home' ? [hero(), grids()[0], ...grids()[1].children] : $$('.masar-card-hover', page), list = (items.length > 2 ? items : [...shell.children]).filter(e => e.offsetHeight > 40 && !e.closest('.hidden'));
      let prev = -99; list.forEach(e => { const q = box(e); if (q.cy - prev < 40 || q.cy > b.b - 24) return; prev = q.cy; marks.push([x, q.cy, [e]]); if (!small) branch(`M${x} ${q.cy}L${q.r - 4} ${q.cy}`, e); });
    } else { main.removeAttribute('d'); total = 0; return; }

    main.setAttribute('d', rounded(pts, small ? 22 : 54)); main.setAttribute('stroke-width', T); total = main.getTotalLength();
    samples = []; for (let l = 0; l <= total; l += 8) { const p = main.getPointAtLength(l); samples.push([l, p.x, p.y]); }
    const R = small ? 5 : mode === 'login' ? 11 : 8;
    marks.forEach(([x, y, cards, jx]) => {
      const c = el('circle', { cx: x, cy: y, r: R, 'stroke-width': R * .45 }, nodesG); c.cards = cards || []; const ref = jx ? [jx, pts[3][1]] : [x, y];
      let best = 1e9, at = 0; samples.forEach(([l, px, py]) => { const d = (px - ref[0]) ** 2 + (py - ref[1]) ** 2; if (d < best) { best = d; at = l; } }); nodes.push({ c, at });
    });
    pulses.forEach(p => p.setAttribute('r', Math.max(1.4, T * .22)));
    $$('path', faint).forEach(p => { let y = mode === 'login' ? null : box(p.card).cy, n = y === null ? nodes[nodes.length - 1] : nodes.reduce((a, b) => Math.abs(b.c.getAttribute('cy') - y) < Math.abs(a.c.getAttribute('cy') - y) ? b : a, nodes[0]); p.at = n ? n.at : 0; p.v = 0; });
  }

  /* ---------- numbers count up, then return to React's exact text ---------- */
  function count(scope) {
    $$('.tabular-nums', scope).forEach(e => {
      if (e.dataset.mCount) return; e.dataset.mCount = 1;
      const n = [...e.childNodes].find(x => x.nodeType === 3 && /^\s*\d+(\.\d+)?\s*%?\s*$/.test(x.nodeValue)); if (!n) return;
      const full = n.nodeValue, v = parseFloat(full), dec = (full.match(/\.(\d+)/) || [, ''])[1].length, t0 = performance.now() + 250; let mine = full;
      const step = now => {
        if (n.nodeValue !== mine) return;               // the app changed it: leave it alone
        const p = clamp(0, 1, (now - t0) / 1300); mine = p === 1 ? full : full.replace(/\d+(\.\d+)?/, (v * (1 - (1 - p) ** 4)).toFixed(dec));
        n.nodeValue = mine; if (p < 1) requestAnimationFrame(step);
      }; requestAnimationFrame(step);
    });
  }

  const io = new IntersectionObserver(es => {
    let i = 0; es.forEach(e => {
      if (!e.isIntersecting) return; io.unobserve(e.target);
      const r = e.boundingClientRect, side = r.left + r.width / 2 > innerWidth / 2 ? 1 : -1, wide = r.width > innerWidth * .6;
      const a = e.target.animate([{ opacity: wide ? .4 : 0, transform: `perspective(900px) translate3d(${wide ? 0 : -side * 34}px,${wide ? 22 : 46}px,0) rotateX(${wide ? -6 : -16}deg) rotateY(${wide ? 0 : side * 22}deg)` }, { opacity: 1, transform: 'none' }], { duration: 620, delay: 40 + Math.min(i++, 5) * 50, easing: OUT, fill: 'backwards' });
      setTimeout(() => a.finish(), 1100); // content must never wait on an animation clock that has stalled
    });
  });

  // A section opens from the spot you pressed, like the flood in the story page.
  function enter(p) {
    const fresh = performance.now() - tap.t < 1200, r = p.getBoundingClientRect(), x = fresh ? tap.x : innerWidth / 2, y = fresh ? tap.y : 120;
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const at = `${x - r.left}px ${y - r.top}px`;
    p.animate([{ clipPath: `circle(0px at ${at})` }, { clipPath: `circle(${far}px at ${at})` }], { duration: 720, easing: 'cubic-bezier(.6,0,.2,1)' });
    ring.animate([{ opacity: .9, transform: `translate(${x}px,${y}px) scale(0)` }, { opacity: .55, offset: .5 }, { opacity: 0, transform: `translate(${x}px,${y}px) scale(${far / 50})` }], { duration: 760, easing: 'cubic-bezier(.6,0,.2,1)' });
  }

  function dress() {
    const h = hero(), home = mode === 'home' ? grids() : [];
    if (h) h.classList.add('m-tilt', 'm-hero');
    if (home.length) { home[0].classList.add('m-stats'); home[1].classList.add('m-route'); }
    $$('main .masar-card-hover').forEach(c => c.classList.add(home.length ? 'm-row' : 'm-tilt'));
    const items = home.length ? [home[0], ...home[1].children] : page ? ($$('.masar-card-hover', page).length > 2 ? $$('.masar-card-hover', page) : [...(page.firstElementChild || page).children].slice(1)) : [];
    items.forEach(i => { if (!i.mSeen) { i.mSeen = 1; io.observe(i); } });
    if (page) count(page);
  }

  let queued = false;
  function scan() {
    queued = false;
    const p = $('main .animate-masar-page'), login = !p && $('#root form button[type=submit]');
    const next = login ? 'login' : p ? (hero() && grids().length > 1 ? 'home' : 'section') : '', view = p && p.firstElementChild, key = next + (view ? location.hash : '');
    const changed = key !== scan.key;
    mode = next; body.dataset.view = location.hash.slice(1); body.classList.toggle('m-login', mode === 'login'); body.classList.toggle('m-app', !!p);
    if (changed) { scan.key = key; drawn = 0; page = p; if (p) enter(p); else if (login) { const c = login.closest('.rounded-3xl'); const a = c && c.animate([{ opacity: 0, transform: 'perspective(1100px) translateY(70px) rotateX(-24deg)' }, { opacity: 1, transform: 'none' }], { duration: 900, easing: OUT }); a && setTimeout(() => a.finish(), 1300); c && c.classList.add('m-tilt'); } }
    page = p; dress(); layout(changed);
  }
  new MutationObserver(ms => {
    for (const m of ms) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      const modal = n.matches('.fixed.inset-0') ? n : n.querySelector('.fixed.inset-0'), card = modal && [...modal.children].find(c => c.offsetHeight > 120 && !/absolute|fixed/.test(c.className));
      if (card) card.animate([{ opacity: 0, transform: 'perspective(1200px) translateY(60px) rotateY(-62deg) scale(.86)' }, { opacity: 1, transform: 'none' }], { duration: 820, easing: OUT });
    }
    if (!queued) { queued = true; requestAnimationFrame(scan); }
  }).observe(root, { childList: true, subtree: true });
  new ResizeObserver(() => layout()).observe(root); addEventListener('resize', () => layout());
  document.fonts.ready.then(() => layout(true));

  /* ---------- pointer tilt ---------- */
  let live = null;
  const drop = () => { if (!live) return; live.classList.remove('m-live'); live.style.transform = ''; hot(live, false); live = null; };
  const hot = (c, on) => { nodes.forEach(n => n.c.cards.includes(c) && n.c.classList.toggle('hot', on)); $$('path', faint).forEach(p => p.card === c && p.classList.toggle('hot', on)); };
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const c = e.target.closest && e.target.closest('.m-tilt,.m-row');
    if (c !== live) { drop(); if (c) { live = c; c.classList.add('m-live'); hot(c, true); } }
    if (!live || live.classList.contains('m-row')) return;
    const r = live.getBoundingClientRect(), x = clamp(0, 1, (e.clientX - r.left) / r.width), y = clamp(0, 1, (e.clientY - r.top) / r.height), k = live.classList.contains('m-hero') ? 22 : Math.min(14, 4200 / r.width);
    live.style.setProperty('--mx', x * 100 + '%'); live.style.setProperty('--my', y * 100 + '%'); live.style.setProperty('--sx', 1 - x);
    live.style.transform = `perspective(900px) rotateX(${(.5 - y) * k * .8}deg) rotateY(${(x - .5) * k}deg) translateZ(14px)`;
  }, { passive: true });
  document.addEventListener('pointerleave', drop); 

  /* ---------- line follows the scroll ---------- */
  let last = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(now - last, 50); last = now; if (!total || document.hidden) return;
    const edge = scrollY + innerHeight * .78, end = scrollY + innerHeight >= document.documentElement.scrollHeight - 40; let target = total;
    if (mode !== 'login' && !end) { target = 0; for (const s of samples) { if (s[2] > edge) break; target = s[0]; } }
    const gap = target - drawn; drawn += gap * (1 - Math.pow(.93, dt / 16.7)); if (Math.abs(gap) < .5) drawn = target;
    main.setAttribute('stroke-dasharray', `${drawn} ${total + 60}`); main.style.visibility = drawn < 2 ? 'hidden' : 'visible';
    nodes.forEach(n => { const on = drawn >= n.at - 6; if (on !== n.on) { n.on = on; n.c.classList.toggle('on', on); } });
    faint.childNodes.forEach(p => { const v = clamp(0, 1, p.v + (drawn >= p.at - 6 ? dt : -dt) / 700); if (v !== p.v) { p.v = v; p.setAttribute('stroke-dashoffset', 1 - (1 - (1 - v) ** 3)); } });
    pulses.forEach((p, i) => { const l = drawn < 80 ? -1 : (now * .16 + i * drawn / 3) % drawn, s = l < 0 ? null : samples[Math.floor(l / 8)]; p.style.opacity = s ? .95 : 0; if (s) { p.setAttribute('cx', s[1]); p.setAttribute('cy', s[2]); } });
  }
  requestAnimationFrame(frame); scan();
})();
