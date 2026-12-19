(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = $('#root'), body = document.body, OUT = 'cubic-bezier(.16,1,.3,1)', clamp = (a, b, v) => Math.min(b, Math.max(a, v));
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches || !Element.prototype.animate;
  body.classList.add(still ? 'm-still' : 'm-on'); // same design either way; m-still only takes the movement out

  // Five lanes sweep across the screen between pages.
  const sweep = document.createElement('div'); sweep.id = 'm-sweep'; sweep.setAttribute('aria-hidden', 'true'); sweep.innerHTML = '<i></i>'.repeat(5); body.append(sweep);
  let sweeping = 0;
  function runSweep() {
    sweep.style.visibility = 'visible'; const id = ++sweeping;
    [...sweep.children].forEach((l, i) => l.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-101%)' }], { duration: 620, delay: 60 + [2, 1, 0, 1.4, 2.6][i] * 55, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'both' }));
    setTimeout(() => { if (id === sweeping) sweep.style.visibility = 'hidden'; }, 900); // never left covering the page, even if an animation stalls
  }

  // Numbers count up, then return to the app's exact text.
  function count(scope) {
    $$('.tabular-nums', scope).forEach(e => {
      if (e.dataset.mCount) return; e.dataset.mCount = 1;
      const n = [...e.childNodes].find(x => x.nodeType === 3 && /^\s*\d+(\.\d+)?\s*%?\s*$/.test(x.nodeValue)); if (!n) return;
      const full = n.nodeValue, v = parseFloat(full), dec = (full.match(/\.(\d+)/) || [, ''])[1].length, t0 = performance.now() + 350; let mine = full;
      const step = now => {
        if (n.nodeValue !== mine) return;               // the app changed it: leave it alone
        const p = clamp(0, 1, (now - t0) / 1200); mine = p === 1 ? full : full.replace(/\d+(\.\d+)?/, (v * (1 - (1 - p) ** 4)).toFixed(dec));
        n.nodeValue = mine; if (p < 1) requestAnimationFrame(step);
      }; requestAnimationFrame(step);
    });
  }
  const run = (e, frames, o) => { const a = e.animate(frames, { easing: OUT, fill: 'backwards', ...o }); setTimeout(() => a.finish(), (o.duration || 0) + (o.delay || 0) + 500); }; // content must never wait on a stalled clock

  let key, queued = false;
  function scan() {
    queued = false;
    const page = $('main .animate-masar-page'), login = !page && $('#root form button[type=submit]');
    const hero = page && $('main .max-w-md.bg-gradient-to-br'), grids = page ? $$('main .grid.auto-rows-fr') : [], home = !!hero && grids.length > 1;
    body.classList.toggle('m-login', !!login); body.classList.toggle('m-app', !!page);
    home ? body.dataset.home = 1 : delete body.dataset.home; body.dataset.view = location.hash.slice(1);
    if (home) { hero.classList.add('m-hero'); grids[0].classList.add('m-stats'); grids[1].classList.add('m-route'); }
    if (still) return;
    if (page) count(page);
    const next = login ? 'login' : page && page.firstElementChild ? (home ? 'home' : 'section' + location.hash) : ''; if (next === key || !next) return;
    const first = key === undefined; key = next;
    if (login) return void run(login.closest('.rounded-3xl'), [{ opacity: 0, transform: 'translateY(60px) rotate(-3deg)' }, { opacity: 1, transform: 'none' }], { duration: 800 });
    if (!first) runSweep();
    if (home) {
      run($('h1', hero), [{ clipPath: 'inset(-20% 0 -20% 100%)' }, { clipPath: 'inset(-20% 0 -20% 0)' }], { duration: 900, delay: 320, easing: 'cubic-bezier(.6,0,.2,1)' });
      [...grids[1].children].forEach((l, i) => [...l.children].forEach(c => run(c, [{ transform: 'translateX(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 600, delay: 380 + i * 55 })));
    } else run(page, [{ transform: 'translateX(-48px)' }, { transform: 'none' }], { duration: 700, delay: 140 });
  }
  new MutationObserver(ms => {
    if (!still) for (const m of ms) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      const modal = n.matches('.fixed.inset-0') ? n : n.querySelector('.fixed.inset-0'), card = modal && [...modal.children].find(c => c.offsetHeight > 120 && !/absolute|fixed/.test(c.className));
      if (card) run(card, [{ opacity: 0, transform: 'translateY(70px) rotate(-2.5deg)' }, { opacity: 1, transform: 'none' }], { duration: 650 });
    }
    if (!queued) { queued = true; requestAnimationFrame(scan); }
  }).observe(root, { childList: true, subtree: true });
  scan();
})();
