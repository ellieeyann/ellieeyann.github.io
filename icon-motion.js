/* icon-motion.js — line boil + entrances for the hand-drawn Ellie avatar and paper plane.
   Settings match the chosen portfolio intro mix: Peek-a-boo avatar, Fly-in plane,
   jitter on at 10 fps / strength 4, drawings at 1.5x speed.

   Usage (see ellie-icons.html for the markup it expects):
     IconMotion.boil(svg)                         // live line boil on a whole <svg>
     IconMotion.peekaboo(avatarSvg, {delay:.45})  // avatar rises from below, tilts, smiles, then blinks forever
     IconMotion.flyIn(planeSvg, {delay:1.2})      // plane swoops in along a curve, banks and settles
     IconMotion.popHop(avatarSvg)                 // alternate avatar entrance: squash-stretch pop + hop
   Every entrance takes {delay (s), speed (default 1.5), onVisible (default true: waits until on screen)}.
   With prefers-reduced-motion the icons sit at rest and the boil stays off.
   (ellieeyann.com: flyIn also takes path / ease / settle; see flyIn. boil takes margin and can
   shrink its area later with region(); entrances take onDone. Unchanged values aren't rewritten.) */
(function (root) {
  const NS = 'http://www.w3.org/2000/svg', PI = Math.PI;
  const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const sg = (t, a, b) => cl((t - a) / (b - a));
  const lerp = (a, b, p) => a + (b - a) * p;
  const E = {
    out: p => 1 - (1 - p) ** 3,
    io: p => p < .5 ? 4 * p * p * p : 1 - ((-2 * p + 2) ** 3) / 2,
    sine: p => -(Math.cos(PI * p) - 1) / 2,
    back: (p, c = 1.8) => 1 + (c + 1) * ((p - 1) ** 3) + c * ((p - 1) ** 2)
  };
  const wob = (t, f, d) => t <= 0 ? 0 : Math.exp(-d * t) * Math.sin(2 * PI * f * t);      // damped wiggle → 0
  const spring = (t, f, d) => t <= 0 ? 0 : 1 - Math.exp(-d * t) * Math.cos(2 * PI * f * t); // damped spring → 1
  const reduced = () => root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* transform helper: translate, rotate and scale around a pivot (px,py), in the SVG's own units.
     Values are rounded (to a thousandth of a unit, far below a pixel) and only written when they
     change: every write redraws the drawing, line boil and all, and a settled drawing's damped
     wiggles never quite reach zero, so unrounded it would redraw every frame forever. Browsers
     that draw SVG filters on the CPU (Safari) feel that as a sluggish page and cursor. */
  const r3 = v => Math.round(v * 1000) / 1000;
  const tf = (e, o) => {
    if (!e) return;
    const sx = o.sx ?? o.s ?? 1, sy = o.sy ?? o.s ?? 1, px = o.px || 0, py = o.py || 0;
    const v = `translate(${r3((o.x || 0) + px)} ${r3((o.y || 0) + py)}) rotate(${r3(o.r || 0)}) ` +
              `scale(${r3(sx)} ${r3(sy)}) translate(${-px} ${-py})`;
    if (e.getAttribute('transform') !== v) e.setAttribute('transform', v);
  };
  const op = (e, v) => {
    if (!e) return;
    v = String(r3(v));
    if (e.style.opacity !== v) e.style.opacity = v;
  };
  const part = (svg, name) => svg.querySelector(`[data-part="${name}"]`);

  /* ---------- line boil ----------
     fractal noise displaces the strokes; swapping the noise seed (1→6) at `fps` makes the lines
     redraw themselves like hand-animated "boil". Strength is in the SVG's own units.
     The noise is worked out over the drawing plus `margin` (a multiple of its size) on every side.
     The default 3 leaves room for an entrance that starts far outside the drawing (the plane's
     fly-in); a drawing that stays put needs far less, and a smaller area is much cheaper where
     filters are drawn on the CPU (Safari). The noise itself doesn't depend on the area, so
     region(margin) can shrink it later (once the plane has landed) with no visible change. */
  let uid = 0;
  function boil(svg, { fps = 10, strength = 4, frequency = .028, octaves = 2, seeds = 6, margin = 3 } = {}) {
    if (reduced()) return { stop() {}, region() {} };
    const id = 'boil' + (++uid), vb = svg.viewBox.baseVal;
    const area = k => {
      const m = Math.max(vb.width, vb.height) * k;
      return { x: vb.x - m, y: vb.y - m, width: vb.width + 2 * m, height: vb.height + 2 * m };
    };
    const a = area(margin);
    let defs = svg.querySelector('defs');
    if (!defs) { defs = document.createElementNS(NS, 'defs'); svg.prepend(defs); }
    defs.insertAdjacentHTML('beforeend',
      `<filter id="${id}" filterUnits="userSpaceOnUse" x="${a.x}" y="${a.y}" width="${a.width}" height="${a.height}">
         <feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="${octaves}" seed="1"/>
         <feDisplacementMap in="SourceGraphic" scale="${strength}" xChannelSelector="R" yChannelSelector="G"/>
       </filter>`);
    const filter = defs.querySelector(`#${id}`), turb = filter.querySelector('feTurbulence');
    // filter goes on a group that never moves, so the boil region stays put while the art animates inside it
    const host = part(svg, 'boil') || svg;
    host.setAttribute('filter', `url(#${id})`);
    let last = -1, raf;
    const tick = now => {
      const s = 1 + Math.floor(now / 1000 * fps) % seeds;
      if (s !== last) { turb.setAttribute('seed', s); last = s; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return {
      stop() { cancelAnimationFrame(raf); host.removeAttribute('filter'); },
      region(k) { const r = area(k); for (const key in r) filter.setAttribute(key, r[key]); }
    };
  }

  /* ---------- tiny player ----------
     (ellieeyann.com: onDone, if given, runs once when a timed entrance finishes) */
  function play(svg, fn, { delay = 0, speed = 1.5, duration = Infinity, onVisible = true, rest, onDone } = {}) {
    if (reduced()) { (rest || (() => fn(99)))(); return; }
    // one running entrance per element: replaying cancels the previous one
    const key = fn.key || 'main';
    svg._im = svg._im || {};
    svg._im[key]?.cancel();
    let raf, io, dead = false;
    svg._im[key] = { cancel() { dead = true; cancelAnimationFrame(raf); io?.disconnect(); } };
    fn(-1); // hide / set the "before" state
    const start = () => {
      const t0 = performance.now() + delay * 1000;
      const tick = now => {
        if (dead) return;
        const t = (now - t0) / 1000 * speed;      // take-time (speed 1.5 = the chosen 1.5x drawings)
        fn(t);
        if (t < duration) raf = requestAnimationFrame(tick);
        else if (onDone) onDone();
      };
      raf = requestAnimationFrame(tick);
    };
    if (onVisible && 'IntersectionObserver' in root) {
      io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); start(); } }, { threshold: .4 });
      io.observe(svg);
    } else start();
  }

  /* ---------- avatar ---------- */
  // eye blink every 3.6 take-seconds (2.4 s at 1.5x); returns eye height 0..1
  const blink = e => { if (e < 0) return 1; const ph = (e + 2.6) % 3.6; return ph < .16 ? 1 - .85 * Math.sin(PI * ph / .16) : 1; };
  const AV = { pivotX: 214, chinY: 505, footY: 531, eyeL: [194.9, 457.4], eyeR: [233.9, 453.7], smile: [215, 460], rise: 175 };
  const eyes = (svg, s) => {
    tf(part(svg, 'eye-l'), { sy: s, px: AV.eyeL[0], py: AV.eyeL[1] });
    tf(part(svg, 'eye-r'), { sy: s, px: AV.eyeR[0], py: AV.eyeR[1] });
  };

  // Peek-a-boo: rises up from behind its own bottom edge (clip-path), eyes squinted,
  // overshoots, tilts its head with a damped wiggle, eyes pop open, smile pops on, then blinks.
  function peekaboo(svg, opts = {}) {
    const av = part(svg, 'avatar'), smile = part(svg, 'smile');
    play(svg, t => {
      if (t < 0) { op(av, 0); return; }
      op(av, 1);
      tf(av, { y: (1 - E.back(sg(t, 0, .55), 1.4)) * AV.rise, r: wob(t - .5, 1.5, 3.2) * 9, px: AV.pivotX, py: AV.chinY });
      eyes(svg, t < .62 ? .08 : blink(t - 1.7));
      tf(smile, { s: E.back(sg(t, .66, .86), 2.4), px: AV.smile[0], py: AV.smile[1] });
    }, { ...opts, rest: () => { op(av, 1); tf(av, {}); eyes(svg, 1); tf(smile, {}); } });
  }

  // Pop & hop (alternate): springs up from nothing with squash and stretch, then a happy little hop.
  function popHop(svg, opts = {}) {
    const av = part(svg, 'avatar');
    svg.querySelector('[data-part="avatar-wrap"]')?.removeAttribute('clip-path');
    play(svg, t => {
      if (t < 0) { op(av, 0); return; }
      op(av, 1);
      const s = spring(t, 1.8, 6.5), w = wob(t, 1.8, 6.5) * .28;
      let sx = s * (1 + w), sy = s * (1 - w);
      const hp = sg(t, .75, 1.12);
      if (t > .62 && t < .75) { const a = Math.sin(PI * sg(t, .62, .75)); sy *= 1 - .1 * a; sx *= 1 + .08 * a; }  // crouch
      const y = -46 * Math.sin(PI * hp);
      if (hp > 0 && hp < 1) { sy *= 1 + .07 * Math.sin(PI * hp); sx *= 1 - .05 * Math.sin(PI * hp); }       // stretch in the air
      const l = wob(t - 1.12, 2.6, 7) * .16; sy *= 1 - l; sx *= 1 + l;                                      // landing jiggle
      tf(av, { y, sx, sy, px: AV.pivotX, py: AV.footY });
      eyes(svg, t > .75 && t < 1.12 ? .12 : blink(t - 1.6));
    }, { ...opts, rest: () => { op(av, 1); tf(av, {}); eyes(svg, 1); } });
  }

  /* ---------- paper plane ---------- */
  const PL = {
    pivot: [586, 610],
    heading: -24.2,  // the drawing's nose angle, so the plane can point along its path
    // flight path as offsets from the resting spot: starts low-left, swoops up and lands
    path: 'M-340 230C-230 225-110 175-45 85C-22 45-6 12 0 0'
  };
  const LUT = {};
  function lut(d, n = 300) {
    if (LUT[d]) return LUT[d];
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden');
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.appendChild(p); document.body.appendChild(s);
    const L = p.getTotalLength(), a = [];
    for (let i = 0; i <= n; i++) { const q = p.getPointAtLength(L * i / n); a.push([q.x, q.y]); }
    s.remove();
    return LUT[d] = a;
  }
  function at(a, p) {
    p = cl(p); const f = p * (a.length - 1), i = Math.min(a.length - 2, Math.floor(f)), u = f - i;
    const A = a[i], B = a[i + 1], C = a[Math.min(a.length - 1, i + 2)], Z = a[Math.max(0, i - 1)];
    return { x: A[0] + (B[0] - A[0]) * u, y: A[1] + (B[1] - A[1]) * u, a: Math.atan2(C[1] - Z[1], C[0] - Z[0]) * 180 / PI };
  }
  const nAng = a => ((a + 540) % 360) - 180;

  // Fly in: follows the curve nose-first (banking with the path), grows from 55% to full size,
  // levels out over the last stretch, then settles with a small damped wobble.
  // Options (defaults are the original mix): path (flight path, as offsets from the resting
  // spot), ease (how progress along it is paced), settle (landing wobble, in degrees).
  function flyIn(svg, opts = {}) {
    const pl = part(svg, 'plane'), L = lut(opts.path || PL.path);
    const ease = opts.ease || E.sine, settle = opts.settle ?? 6;
    play(svg, t => {
      if (t < 0) { op(pl, 0); return; }
      const p = ease(sg(t, 0, .95)), m = at(L, p);
      let r = nAng(m.a - PL.heading);
      r = lerp(r, 0, E.io(sg(p, .72, 1)));
      tf(pl, { x: m.x, y: m.y, r: r + wob(t - .95, 2.4, 5) * settle, s: .55 + .45 * E.out(p), px: PL.pivot[0], py: PL.pivot[1] });
      op(pl, sg(t, 0, .06));
    }, { duration: 3, ...opts, rest: () => { op(pl, 1); tf(pl, {}); } });
  }

  root.IconMotion = { boil, peekaboo, popHop, flyIn, ease: E, wob, spring };
})(window);
