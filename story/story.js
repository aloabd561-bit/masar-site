(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tracks = $$('.tracks button');
  const pick = b => { tracks.forEach(t => t.setAttribute('aria-pressed', t === b)); $('#rqName').textContent = b.textContent; $('#rqGpa').textContent = b.dataset.gpa; };
  $('.bars').innerHTML = Array.from({ length: 34 }, (_, i) => `<i style="--w:${1 + (i * 7 % 4)}px"></i>`).join('');

  // Without GSAP, or with reduced motion, the page stays as plain stacked sections.
  if (!window.gsap || !window.ScrollTrigger || matchMedia('(prefers-reduced-motion:reduce)').matches) {
    tracks.forEach(b => b.onclick = () => pick(b));
    return;
  }
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
  document.documentElement.classList.add('motion');

  const stage = $('#stage'), story = $('#story'), panels = $$('.panel'), cam = $('#cam'), path = $('#path'), str = $('#string');
  const wR = $('#wR'), wL = $('#wL'), head = $('#head'), pulses = $$('.pulse'), phonePos = $('.phone-pos'), tilt = $('.phone-tilt'), phone = $('#phone');
  const NS = 'http://www.w3.org/2000/svg', clamp = gsap.utils.clamp, lerp = gsap.utils.interpolate;
  const DURATION = 22.6, VH_PER_UNIT = 52;
  story.style.height = DURATION * VH_PER_UNIT + 100 + 'vh';

  // Phone body: stacked slabs give it real thickness when it turns.
  for (let i = 9; i >= 0; i--) {
    const s = document.createElement('div');
    s.className = 'slab' + (i && i < 9 ? ' edge' : '');
    s.style.transform = `translateZ(${-i * 1.6}px)`;
    phone.prepend(s);
  }
  for (let i = 0; i < 4; i++) $('#branches').append(document.createElementNS(NS, 'path'));

  const S = { u: 0, k: 0, open: 0, branch: 0, px: .3, py: 1.7, ps: 1, rx: 0, ry: 0, rz: 0, fx: .3, fy: .52, light: 0 };
  let W, H, mobile, L, O, T, N, lens, total, seamR, seamL, baseY, midY, sel = 1, stations = [];

  /* Layout: every number is a fraction of the viewport inside its own panel. */
  const layouts = {
    desktop: {
      o: [[0, 0], [0, 1.25], [-1.2, 1.4], [-1.2, 2.65], [-2.4, 2.21], [-2.4, 3.46]],
      down: .085, enter1: -.1, phone1: [.3, .5], out1: .945, split: [.61, .8], nodes: [.2, .35, .5, .65, .8], nodeX: .46,
      phone2: [.17, .5], phone3: [.47, .5], into3: [[.47, -.13]], out3: [[.47, .66]],
      marks: [[.32, .66], [.262, .57], [.204, .62], [.146, .44], [.088, .3]],
      A: .7, B: .25, ground: .74, turn5: .09, card: [.28, .5]
    },
    mobile: {
      o: [[0, 0], [0, 1.25], [-1.2, 1.705], [-1.2, 2.955], [-2.4, 2.635], [-2.4, 3.885]],
      down: .07, phone1: [.5, .67], enter1: .4, out1: .965, split: [.93, .55], nodes: [.4, .475, .55, .625, .7], nodeX: .74,
      phone2: [.5, 1.0], via2: .07, phone3: [.5, .98], into3: [[.982, -.13]], out3: [[.982, .56]],
      marks: [[.86, .56], [.69, .52], [.52, .55], [.35, .46], [.17, .4]],
      A: .76, B: .24, ground: .72, turn5: .04, card: [.5, .29]
    }
  };

  function rounded(pts) {
    let d = `M${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], p = pts[i], b = pts[i + 1];
      const la = Math.hypot(p.x - a.x, p.y - a.y), lb = Math.hypot(b.x - p.x, b.y - p.y);
      const r = Math.min(p.r ?? Math.min(W, H) * .13, la / 2, lb / 2);
      if (!r) continue;
      d += `L${p.x - (p.x - a.x) / la * r} ${p.y - (p.y - a.y) / la * r}Q${p.x} ${p.y} ${p.x + (b.x - p.x) / lb * r} ${p.y + (b.y - p.y) / lb * r}`;
    }
    const e = pts[pts.length - 1];
    return d + `L${e.x} ${e.y}`;
  }

  const ctx = document.createElement('canvas').getContext('2d');
  function word() {
    // The kashida's real thickness and height come from the font, so the line continues it exactly.
    ctx.font = '700 200px Alexandria';
    const m = ctx.measureText('ـ'), top = m.actualBoundingBoxAscent / 200, bot = -m.actualBoundingBoxDescent / 200;
    [wR, wL].forEach(t => t.setAttribute('font-size', 100));
    const a = wR.getComputedTextLength(), b = wL.getComputedTextLength(), gap = W * (mobile ? .2 : .3);
    const fs = Math.min((W * (mobile ? .9 : .84) - gap) / (a + b) * 100, H * .5);
    T = Math.max((top - bot) * fs, 5); N = Math.max(T * .5, 8);
    const full = (a + b) / 100 * fs + gap;
    baseY = H * .54; midY = baseY - (top + bot) / 2 * fs;
    seamR = W / 2 + full / 2 - a / 100 * fs; seamL = seamR - gap;
    wR.setAttribute('font-size', fs); wL.setAttribute('font-size', fs); wL.setAttribute('text-anchor', 'end');
    wR.setAttribute('x', seamR); wR.setAttribute('y', baseY); wL.setAttribute('y', baseY); wL.setAttribute('x', seamR);
    // SVG text inherits rtl, which flips anchors: force ltr anchoring, shaping stays Arabic.
    [wR, wL].forEach(t => t.setAttribute('direction', 'ltr'));
  }

  function geometry() {
    W = stage.clientWidth; H = stage.clientHeight;
    mobile = matchMedia('(max-width:760px),(max-aspect-ratio:1/1)').matches;
    L = layouts[mobile ? 'mobile' : 'desktop']; O = L.o;
    word();
    const at = (i, [x, y], mark, r) => ({ x: (O[i][0] + x) * W, y: (O[i][1] + y) * H, mark, r });
    const ny = L.nodes[sel], pts = [{ x: seamL, y: midY, mark: 'start' }, { x: L.down * W, y: midY }];
    if (L.enter1 != null) pts.push(at(1, [L.down, L.enter1]), at(1, [L.phone1[0], L.enter1]));
    pts.push(at(1, L.phone1, 'p1'), at(1, [L.phone1[0], L.out1]), at(2, L.split, 'split', 0));
    const prefix = rounded(pts);
    const sp = at(2, L.split), nd = at(2, [L.nodeX, ny]);
    const curve = y => { const n = at(2, [L.nodeX, y]), mx = (sp.x + n.x) / 2; return `C${mx} ${sp.y} ${mx} ${n.y} ${n.x} ${n.y}`; };
    const tail = [{ ...nd, mark: 'node' }];
    if (L.via2) tail.push(at(2, [L.via2, ny]), at(2, [L.via2, .88]), at(2, [.5, .88], 0, 30));
    else tail.push(at(2, [L.phone2[0], ny]));
    const under = [at(2, [L.phone2[0], 1.12]), at(3, L.into3[0])];
    tail.push(...(L.via2 ? [at(2, L.phone2, 'p2')] : []));
    if (!L.via2) tail[tail.length - 1].mark = 'p2';
    tail.push(...under);
    if (!mobile) tail.push(at(3, L.phone3));
    tail.push(at(3, L.out3[0], 'p3'));
    L.marks.forEach((m, i) => tail.push(at(3, m, 'g' + i, W * .02)));
    tail.push(at(4, [L.A, L.ground], 'A'), at(4, [L.B, L.ground], 'B'), at(4, [L.turn5, L.ground]), at(4, [L.turn5, 1.12]), at(4, [L.card[0], 1.12]), at(5, L.card, 'end'));
    const tailD = p => rounded(p).replace(/^M[^L]+/, '');
    // Measure the drawn length at each named point.
    const marks = ['start', 'p1', 'split', 'node', 'p2', 'p3', 'g0', 'g1', 'g2', 'g3', 'g4', 'A', 'B', 'end'];
    const measure = d => { path.setAttribute('d', d); return path.getTotalLength(); };
    const whole = prefix + curve(ny) + tailD(tail);
    const full = measure(whole);
    const nearest = p => {
      let best = 0, bd = 1e12;
      for (let l = 0; l <= full; l += 6) { const q = path.getPointAtLength(l), d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2; if (d < bd) { bd = d; best = l; } }
      return best;
    };
    const all = [...pts, ...tail];
    lens = marks.map(m => m === 'start' ? 0 : m === 'end' ? full : nearest(all.find(p => p.mark === m)));
    total = full;
    path.setAttribute('stroke-dasharray', total + ' ' + (total + 50)); str.setAttribute('stroke-width', T);
    let bi = 0;
    L.nodes.forEach((y, i) => {
      if (i === sel) return;
      const b = $('#branches').children[bi++];
      b.setAttribute('d', `M${sp.x} ${sp.y}` + curve(y)); b.setAttribute('fill', 'none'); b.setAttribute('stroke', '#8fcdb5'); b.setAttribute('stroke-width', N * .55); b.setAttribute('pathLength', 1); b.setAttribute('stroke-dasharray', '1 2');
    });
    // Station dots
    const g = $('#stations'); g.replaceChildren(); stations = [];
    const dot = (x, y, r, on, fill) => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', r); c.setAttribute('stroke-width', r * .42); if (fill) c.style.fill = fill; g.append(c); stations.push({ c, on }); };
    const R = Math.max(N * .72, 8);
    L.nodes.forEach((y, i) => { const p = at(2, [L.nodeX, y]); dot(p.x, p.y, i === sel ? R : R * .75, i === sel ? () => lens[3] : null, i === sel ? '#0f2a4a' : '#8fcdb5'); });
    L.marks.forEach((m, i) => { const p = at(3, m); dot(p.x, p.y, R * .8, () => lens[6 + i], i === 4 ? '#f59e0b' : '#0f2a4a'); });
    $('.h1').setAttribute('r', R * 1.25); $('.h2').setAttribute('r', R * .78);
    pulses.forEach(p => p.setAttribute('r', Math.max(N * .17, 2)));
    // HTML labels sit on the same fractions
    const pc = v => v * 100 + '%';
    $$('.tracks li').forEach((li, i) => { li.style.right = pc(1 - L.nodeX + (mobile ? .03 : .014)); li.style.top = `calc(${pc(L.nodes[i])} - ${N * .2}px)`; });
    $$('.marks li').forEach((li, i) => { li.style.right = pc(1 - L.marks[i][0]); const under = i === 2; li.style.top = under ? `calc(${pc(L.marks[i][1])} + ${R * 1.3}px)` : 'auto'; li.style.bottom = under ? 'auto' : `calc(${pc(1 - L.marks[i][1])} + ${R * 1.5}px)`; if (i === 3 || i === 0) li.style.right = `calc(${pc(1 - L.marks[i][0])} - ${R * (i ? 2.6 : 1)}px)`; });
    [['.sa', L.A], ['.sb', L.B]].forEach(([s, x]) => { $(s).style.right = pc(1 - x); $(s).style.top = `calc(${pc(L.ground)} - ${N / 2}px)`; });
    $$('.files li').forEach(li => { li.style.right = pc(1 - L.A); li.style.top = pc(L.ground); });
  }

  /* ---------- one master timeline, tied to scroll ---------- */
  let tl, labels = {};
  const colors = { mist: '#e6f1ef', deep: '#0b2038', mint: '#d3eee3', sky: '#dbeaf5', blue: '#0b3f68' };
  function build() {
    const keep = tl ? tl.scrollTrigger.progress : 0;
    tl?.scrollTrigger.kill(); tl?.kill();
    gsap.set(['.tag', '.hint', '.chip', '.scr', '.copy', '.marks li', '.files li', '.tracks li', '.wins rect', '.flood', '.mring', '.mdiag', '.mdots circle', '.who', '.bars i', stage], { clearProps: 'transform,opacity,visibility,strokeDashoffset,fill,backgroundColor' });
    const p1 = L.phone1, p2 = L.phone2, p3 = L.phone3;
    Object.assign(S, { u: 0, k: 0, branch: 0, px: p1[0], py: 1.75, ps: 1, rx: 18, ry: -34, rz: 6, fx: p1[0], fy: p1[1], light: 0 });
    tl = gsap.timeline({ defaults: { ease: 'power2.inOut' }, paused: true });
    const t = tl;
    // 0 → 1 : the word lets go, the line dives
    t.to(S, { u: 1, duration: 1.9 }, .25).to(S, { k: 1, duration: 1.5 }, .65)
      .fromTo('.p0 .tag,.p0 .hint', { opacity: 1, y: 0 }, { opacity: 0, y: -40, duration: .4 }, .3)
      .to(stage, { backgroundColor: colors.deep, duration: 1 }, .8).to(S, { light: 1, duration: .6 }, 1)
      .to(S, { py: p1[1], rx: 8, ry: 22, rz: -3, duration: 1.5, ease: 'power3.out' }, .9)
      .from('.mess', { opacity: 0, y: 70, duration: .7, ease: 'power3.out' }, 1.6);
    // chips begin scattered in depth, then snap home into the phone
    const far = mobile
      ? [[.34, -.2, 60, -24], [-.36, -.16, 140, 18], [.36, .06, 180, 26], [-.34, .12, 40, -20], [.3, .24, 120, 14], [-.3, .3, 200, -32]]
      : [[.2, -.27, 60, -24], [-.17, -.1, 120, 18], [.19, .04, 110, 26], [-.18, .16, 40, -20], [.17, .3, 120, 14], [-.13, .33, 180, -32]];
    $$('.chip').forEach((c, i) => {
      const [x, y, z, r] = far[i];
      t.fromTo(c, { x: x * W, y: y * H, z, rotation: r, rotationY: r * 2, opacity: 0 }, { opacity: 1, duration: .5, immediateRender: true }, 1.5 + i * .06)
        .to(c, { x: x * W * .9, y: y * H * .86, rotation: -r * .6, rotationY: -r, duration: 1.3, ease: 'none' }, 2)
        .to(c, { x: 0, y: 0, z: 0, rotation: 0, rotationY: 0, duration: .9, ease: 'power3.inOut' }, 3.3 + i * .13);
    });
    t.to('.mess', { opacity: 0, y: -60, duration: .5 }, 3.4)
      .to(S, { ry: -14, rx: 4, rz: 0, ps: 1.05, duration: 1.4 }, 3.3)
      .fromTo('.flood', { scale: 0 }, { scale: () => Math.hypot(W, H) / 4.2, duration: 1, ease: 'power2.in' }, 4.3)
      .to(S, { light: 0, duration: .4 }, 4.7)
      .fromTo('.tidy', { opacity: 0, y: 70 }, { opacity: 1, y: 0, duration: .7, ease: 'power3.out' }, 5)
      .set(stage, { backgroundColor: colors.mint }, 5.4).set('.flood', { opacity: 0 }, 5.45)
    // 1 → 2 : five tracks
      .to(S, { u: 2, duration: 1.4 }, 6.3).to(S, { k: 2, duration: 1.4 }, 6.5)
      .to(S, { px: p2[0], py: p2[1], ry: 20, rx: mobile ? 14 : 4, ps: 1, duration: 1.5 }, 6.5)
      .to('.chip', { opacity: 0, z: 80, duration: .35, stagger: .03 }, 6.6)
      .to('.s-home', { xPercent: 100, duration: .6 }, 6.9).fromTo('.s-req', { xPercent: -100 }, { xPercent: 0, duration: .6 }, 6.9)
      .to(S, { branch: 1, duration: 1 }, 7.6).to(S, { u: 3, duration: .9 }, 7.6)
      .fromTo('.tracks li', { opacity: 0, x: 40 }, { opacity: 1, x: 0, duration: .5, stagger: .08, ease: 'power3.out' }, 8)
      .to(S, { u: 4, duration: .8 }, 8.7)
      .to(S, { ry: -10, duration: 2 }, 8.6);
    $$('.steps li').forEach((li, i) => t.call(stepTo, [], 9.1 + i * .4));
    // 2 → 3 : the line becomes the grade curve
    t.to(S, { u: 5, duration: 1.5 }, 11).to(S, { k: 3, duration: 1.5 }, 11)
      .to(S, { px: p3[0], py: p3[1], ry: -24, rx: mobile ? 14 : 6, duration: 1.5 }, 11)
      .to(stage, { backgroundColor: colors.sky, duration: 1 }, 11.2)
      .to('.s-req', { xPercent: 100, duration: .6 }, 11.5).fromTo('.s-grade', { xPercent: -100 }, { xPercent: 0, duration: .6 }, 11.5);
    const c = { v: 0 }, out = $('#gpa');
    t.fromTo(c, { v: 0 }, { v: 98.4, duration: 1.9, ease: 'power2.out', onUpdate: () => out.textContent = c.v.toFixed(1) }, 12)
      .to(S, { ry: 14, duration: 2.4 }, 12.5);
    for (let i = 0; i < 5; i++) t.to(S, { u: 6 + i, duration: .42, ease: 'none' }, 12.5 + i * .42)
      .fromTo($$('.marks li')[i], { opacity: 0, y: 34 }, { opacity: 1, y: 0, duration: .4, ease: 'back.out(2)' }, 12.8 + i * .42);
    // 3 → 4 : moving school
    t.to(S, { u: 11, duration: 1.4 }, 15.2).to(S, { k: 4, duration: 1.4 }, 15.2)
      .to(S, { py: 1.75, rz: 10, duration: 1 }, 15.1).to(stage, { backgroundColor: colors.blue, duration: 1 }, 15.4).to(S, { light: 1, duration: .6 }, 15.6)
      .to(S, { u: 12, duration: 1 }, 16.6);
    $$('.files li').forEach((f, i) => {
      const at = 16.9 + i * .34, far = -(L.A - L.B) * W;
      t.fromTo(f, { x: 0, y: -N, scale: .4, opacity: 0 }, { y: -N - H * (.07 + (i % 2) * .08), scale: 1, opacity: 1, duration: .3, ease: 'power2.out' }, at)
        .to(f, { x: far, duration: 1, ease: 'power1.inOut' }, at + .25).to(f, { y: -N, scale: .4, opacity: 0, duration: .3, ease: 'power2.in' }, at + 1)
        .fromTo($$('.sb .wins rect')[i], { fill: '#6f8ea5' }, { fill: '#f59e0b', duration: .15 }, at + 1.2);
    });
    // 4 → 5 : the line ends inside the logo on the student card
    t.to(S, { u: 13, duration: 1.5 }, 19.9).to(S, { k: 5, duration: 1.4 }, 19.9).to(stage, { backgroundColor: colors.deep, duration: 1 }, 20)
      .fromTo('.cardwrap', { rotation: -9, scale: .82 }, { rotation: 0, scale: 1, duration: 1.4, ease: 'power3.out' }, 20.3)
      .fromTo('.mdiag', { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: .6 }, 21)
      .fromTo('.mring', { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: .8 }, 21.2)
      .fromTo('.mdots circle', { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, duration: .4, stagger: .08, ease: 'back.out(2.5)' }, 21.5)
      .fromTo('.bars i', { scaleY: 0 }, { scaleY: 1, duration: .4, stagger: .015 }, 21.1)
      .fromTo('.p5 .copy', { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: .8, ease: 'power3.out' }, 21)
      .to({}, { duration: .01 }, DURATION - .01);
    labels = [0, 2.9, 10.6, 14.9, 18.4, DURATION];
    ScrollTrigger.create({ trigger: story, start: 'top top', end: 'bottom bottom', scrub: .7, animation: tl });
    ScrollTrigger.refresh();
    if (keep) tl.progress(keep);
    stepTo();
  }
  function stepTo() { const t = tl ? tl.time() : 0; $$('.steps li').forEach((li, i) => li.classList.toggle('on', t >= 9.1 + i * .4 - .01)); }

  /* ---------- frame loop ---------- */
  const ptr = { x: .5, y: .5, sx: 0, sy: 0, seen: 0 }, spring = { y: 0, v: 0 };
  addEventListener('pointermove', e => { ptr.x = e.clientX / innerWidth; ptr.y = e.clientY / innerHeight; ptr.seen = performance.now(); }, { passive: true });
  const bars = $('.idcard');
  const lenAt = u => { const i = clamp(0, lens.length - 2, Math.floor(u)); return lerp(lens[i], lens[i + 1], clamp(0, 1, u - i)); };
  function frame(time, dt) {
    if (!lens || document.hidden) return;
    const f = 1 - Math.pow(.9, Math.min(dt, 50) / 16.7), idle = performance.now() - ptr.seen > 3500;
    const tx = idle ? Math.sin(time * .6) * .28 : ptr.x - .5, ty = idle ? Math.cos(time * .45) * .18 : ptr.y - .5;
    ptr.sx += (tx - ptr.sx) * f; ptr.sy += (ty - ptr.sy) * f;

    const k = clamp(0, O.length - 1, S.k), i = Math.min(Math.floor(k), O.length - 2), cx = lerp(O[i][0], O[i + 1][0], k - i) * W, cy = lerp(O[i][1], O[i + 1][1], k - i) * H;
    cam.setAttribute('transform', `translate(${-cx} ${-cy})`);
    panels.forEach((p, n) => {
      const x = O[n][0] * W - cx, y = O[n][1] * H - cy, on = Math.abs(x) < W * 1.05 && Math.abs(y) < H * 1.05;
      p.style.visibility = on ? 'visible' : 'hidden';
      if (on) p.style.transform = `translate3d(${x}px,${y}px,0)`;
    });

    const len = lenAt(S.u), away = clamp(0, 1, S.u * 12);
    path.setAttribute('stroke-width', lerp(T, N, clamp(0, 1, (k - .7) * 4)));
    path.setAttribute('stroke-dashoffset', total - len + (len < 1 ? 20 : 0)); path.style.visibility = len < 1 ? 'hidden' : 'visible';
    const green = gsap.utils.interpolate('#10a876', '#1fd096', S.light); path.setAttribute('stroke', green); str.setAttribute('stroke', green);

    // The kashida behaves like a plucked string until the story starts.
    const sx = lerp(seamR, seamL, S.open), mid = (seamR + sx) / 2;
    if (k < 1) {
      const near = !idle && Math.abs(ptr.x * W - mid) < (seamR - sx) * .6 && Math.abs(ptr.y * H - midY) < H * .22;
      const goal = near ? (ptr.y * H - midY) * 1.5 : Math.sin(time * 1.6) * T * .35;
      spring.v += ((goal - spring.y) * .09 - spring.v * .13) * Math.min(dt, 34) / 16.7; spring.y += spring.v * Math.min(dt, 34) / 16.7;
      const b = spring.y * (1 - away) * S.open;
      str.setAttribute('d', `M${seamR + T * .3} ${midY}C${lerp(seamR, sx, .35)} ${midY + b} ${lerp(seamR, sx, .65)} ${midY + b} ${sx - T * .3} ${midY}`);
      const slide = Math.min(len, W * 1.5);
      wL.setAttribute('x', sx - slide); wL.style.opacity = 1;
    }
    const tip = path.getPointAtLength(len);
    const showHead = clamp(0, 1, (len - seamL * .55) / 60) * clamp(0, 1, (13 - S.u) * 6);
    head.setAttribute('transform', `translate(${tip.x} ${tip.y}) scale(${showHead})`);
    pulses.forEach((p, n) => {
      const span = Math.min(len, W * 1.6), l = len - span + ((time * W * .16 + n * span / 3) % Math.max(span, 1));
      const q = path.getPointAtLength(l); p.setAttribute('cx', q.x); p.setAttribute('cy', q.y); p.style.opacity = len > 60 ? .9 : 0;
    });
    stations.forEach(s => {
      const v = s.on ? clamp(0, 1, (len - s.on() + 10) / 40) : clamp(0, 1, S.branch * 4 - 3);
      if (v !== s.v) { s.v = v; s.c.style.transformOrigin = `${s.c.getAttribute('cx')}px ${s.c.getAttribute('cy')}px`; s.c.style.transform = `scale(${v})`; }
    });
    $$('#branches path').forEach(b => { b.setAttribute('stroke-dashoffset', 1 - S.branch); b.style.visibility = S.branch > .01 ? 'visible' : 'hidden'; });

    phonePos.style.visibility = S.py > 1.65 ? 'hidden' : 'visible';
    phonePos.style.transform = `translate3d(${S.px * W}px,${S.py * H + Math.sin(time * 1.1) * 5}px,0) scale(${S.ps})`;
    tilt.style.transform = `rotateX(${S.rx - ptr.sy * 16}deg) rotateY(${S.ry + ptr.sx * 26}deg) rotateZ(${S.rz}deg)`;
    $('.flood').style.left = S.fx * W + 'px'; $('.flood').style.top = S.fy * H + 'px';
    if (k > 4) { bars.style.transform = `rotateX(${-ptr.sy * 18}deg) rotateY(${ptr.sx * 26}deg)`; bars.style.setProperty('--mx', ptr.sx * 2); }

    const now = tl ? tl.time() : 0; let cur = 0; [1.4, 7.2, 11.9, 16, 20.7].forEach((v, n) => { if (now >= v) cur = n + 1; });
    if (cur !== frame.cur) { frame.cur = cur; $$('.metro button').forEach((b, n) => n === cur ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')); }
  }

  const now = () => (scrollY - story.offsetTop) / (story.offsetHeight - H) * DURATION;
  let ride;
  const rideTo = time => {
    ride?.kill(); const pos = { y: scrollY };
    ride = gsap.to(pos, { y: story.offsetTop + time / DURATION * (story.offsetHeight - H), duration: clampNum(.9, 3.2, Math.abs(time - now()) * .55), ease: 'power1.inOut', onUpdate: () => scrollTo({ top: pos.y, behavior: 'instant' }) });
    ride.goal = time;
  };
  const clampNum = gsap.utils.clamp, goTo = n => rideTo(labels[n]);
  // Presenting: a clicker or the keyboard rides to the next stop. Touching the wheel or screen gives the scroll back.
  ['wheel', 'touchstart'].forEach(e => addEventListener(e, () => ride?.kill(), { passive: true }));
  addEventListener('keydown', e => {
    const dir = { PageDown: 1, ArrowLeft: 1, ArrowDown: 1, PageUp: -1, ArrowRight: -1, ArrowUp: -1 }[e.key];
    if (!dir || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const stops = [0, 2.9, 6, 10.6, 14.9, 18.4, DURATION], from = ride?.isActive() ? ride.goal : now();
    const next = dir > 0 ? stops.find(x => x > from + .15) : stops.findLast(x => x < from - .15);
    e.preventDefault(); if (next !== undefined) rideTo(next);
  });
  panels.forEach((p, n) => { const b = document.createElement('button'); b.type = 'button'; b.title = p.dataset.name; b.setAttribute('aria-label', p.dataset.name); b.onclick = () => goTo(n); $('.metro').append(b); });

  // Choosing another track re-routes the whole line and replays the request.
  tracks.forEach((b, i) => b.onclick = () => {
    pick(b); sel = i; geometry();
    const li = $$('.steps li'), done = li.map(x => x.classList.contains('on'));
    li.forEach((x, n) => { x.classList.remove('on'); gsap.delayedCall(.25 + n * .28, () => x.classList.toggle('on', tl.time() >= 9.1 + n * .4 - .01)); });
    const u = S.u; if (done[0]) gsap.fromTo(S, { u: 2 }, { u, duration: .9, ease: 'power2.inOut', overwrite: false });
  });

  let lastW = 0, lastH = 0, timer;
  addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => { if (stage.clientWidth === lastW && stage.clientHeight === lastH) return; start(); }, 160); });
  function start() { lastW = stage.clientWidth; lastH = stage.clientHeight; geometry(); build(); }

  document.fonts.load('700 100px Alexandria', 'مسار').catch(() => {}).then(() => {
    start(); gsap.ticker.add(frame);
    gsap.to(S, { open: 1, duration: 1.7, delay: .35, ease: 'elastic.out(1,.62)' });
  });
})();
