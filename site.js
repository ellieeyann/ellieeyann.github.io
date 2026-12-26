// Shared by every page: the zoom-to-fit and the custom cursor.
// Load after icon-motion.js (the cursor borrows its line boil).

(function () {
  'use strict';

  var root = document.documentElement;
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Zoom to fit ----
  // On desktop each page is laid out at the design's native 1512px width
  // and zoomed as one unit so every window size shows the same proportions
  // (zoom, unlike transform, keeps scroll height in sync). Below the mobile
  // breakpoint the layout reflows instead, so the zoom is dropped; scaling
  // 1512px down to a phone would be unreadable.
  var MOBILE = 900;
  function fit() {
    var w = root.clientWidth;
    document.body.style.zoom = w <= MOBILE ? '' : w / 1512;
  }
  window.addEventListener('resize', fit);
  fit();

  // ---- Cursor ----
  // The nav's sketched dot, scaled up, riding the pointer 1:1 (styles in
  // styles.css). It's appended to <html>, not <body>, so the body zoom
  // doesn't scale it or skew its tracking. Only on precise hover devices.
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  var dot = document.createElement('div');
  dot.className = 'cursor-dot';
  dot.setAttribute('aria-hidden', 'true');
  root.appendChild(dot);
  root.classList.add('custom-cursor');

  var CLICKABLE = 'a, button, [role="button"], input, select, textarea, label, [data-deck]';

  window.addEventListener('pointermove', function (e) {
    dot.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)';
    dot.classList.add('on');
    var hit = e.target && e.target.closest ? e.target.closest(CLICKABLE) : null;
    dot.classList.toggle('link', !!hit);
  }, { passive: true });

  window.addEventListener('pointerdown', function () { dot.classList.add('down'); });
  window.addEventListener('pointerup', function () { dot.classList.remove('down'); });

  // Hide the dot when the pointer leaves the window
  root.addEventListener('mouseleave', function () { dot.classList.remove('on'); });
  root.addEventListener('mouseenter', function () { dot.classList.add('on'); });

  // The dot gets the plane's line boil. Its SVG is swapped in for the
  // background copy so the boil can reach its stroke, and the boil is
  // scaled to look the same on screen: the plane is ~0.42px per unit and
  // boils at strength 4, so its edges shift ~0.85px; the dot at 16px is
  // ~2.08px per unit, so it needs about a fifth of the strength, with the
  // noise stretched to match.
  if (calm || !window.IconMotion || !window.fetch) return;
  var NS = 'http://www.w3.org/2000/svg';
  var ratio = 0.4235 / (16 / 7.68582);

  fetch('assets/v3/nav-dot.svg')
    .then(function (response) {
      if (!response.ok) throw new Error(response.status);
      return response.text();
    })
    .then(function (text) {
      var parsed = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
      if (parsed.nodeName.toLowerCase() !== 'svg') return;
      var svg = document.importNode(parsed, true);
      svg.removeAttribute('width');
      svg.removeAttribute('height');
      svg.removeAttribute('style');
      svg.setAttribute('class', 'cursor-dot-art');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      // The boil goes on a group inside the drawing, which every browser filters
      var group = document.createElementNS(NS, 'g');
      group.setAttribute('data-part', 'boil');
      while (svg.firstChild) group.appendChild(svg.firstChild);
      svg.appendChild(group);
      dot.appendChild(svg);
      dot.classList.add('is-drawn');
      window.IconMotion.boil(svg, { fps: 10, strength: 4 * ratio, frequency: 0.028 / ratio });
    })
    .catch(function () {}); // the background copy stays
})();
