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

  // ---- Over pictures: black, or white where it's dark ----
  // On the page the dot inverts what's under it (styles.css), which shows
  // text through it like a highlight. Over a picture (an image, a playing
  // video, a deck slide) inverting would flash colours, so it's solid:
  // it checks how bright the patch under it is and turns white if dark. The patch is the dot's own size,
  // shrunk to 4×4 pixels and averaged. Two thresholds (dark below 40%,
  // light above 50%) stop it flickering at the edge of a dark area, and
  // over a playing video it keeps checking as the frame changes.
  var DARK = 0.4, LIGHT = 0.5;
  var probe = document.createElement('canvas');
  probe.width = probe.height = 4;
  var probeCtx = probe.getContext('2d', { willReadFrequently: true });
  var pointerX = 0, pointerY = 0, checkQueued = false, videoTimer = null;

  // The picture actually showing at this element: a card's video only once
  // it's playing (until then its still shows through), else the element
  function pictureAt(el) {
    if (!el) return null;
    // A card picture under its loop's white layer (home.js) counts as page
    var frame = el.parentElement;
    if (frame && frame.classList.contains('loop-fade') &&
        +getComputedStyle(frame, '::after').opacity > 0.5) return null;
    if (el.tagName === 'VIDEO') {
      if (el.classList.contains('is-playing') && el.readyState >= 2) return el;
      return el.parentElement ? el.parentElement.querySelector('img') : null;
    }
    return el.tagName === 'IMG' ? el : null;
  }

  // Average brightness (0-1) of the picture under the dot, allowing for
  // object-fit cropping; null if it can't be read
  function brightnessUnder(pic) {
    var box = pic.getBoundingClientRect();
    var w = pic.videoWidth || pic.naturalWidth, h = pic.videoHeight || pic.naturalHeight;
    if (!w || !h || !box.width || !box.height) return null;
    var fit = getComputedStyle(pic).objectFit, sx, sy, ox = 0, oy = 0;
    if (fit === 'cover' || fit === 'contain') {
      sx = sy = (fit === 'cover' ? Math.max : Math.min)(box.width / w, box.height / h);
      ox = (box.width - w * sx) / 2;
      oy = (box.height - h * sy) / 2;
    } else {
      sx = box.width / w;
      sy = box.height / h;
    }
    var r = dot.offsetWidth / 2;
    var u = (pointerX - box.left - ox) / sx, v = (pointerY - box.top - oy) / sy;
    var data;
    try {
      probeCtx.clearRect(0, 0, 4, 4);
      probeCtx.drawImage(pic, u - r / sx, v - r / sy, 2 * r / sx, 2 * r / sy, 0, 0, 4, 4);
      data = probeCtx.getImageData(0, 0, 4, 4).data;
    } catch (e) {
      return null;
    }
    var sum = 0, n = 0;
    for (var i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 8) continue; // off the edge of the picture
      sum += (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
      n++;
    }
    return n ? sum / n : null;
  }

  function check() {
    checkQueued = false;
    var under = document.elementFromPoint(pointerX, pointerY);
    var pic = pictureAt(under);
    var dark = dot.classList.contains('on-dark');
    if (pic) {
      var level = brightnessUnder(pic);
      if (level !== null && level < DARK) dark = true;
      else if (level !== null && level > LIGHT) dark = false;
    } else {
      dark = false;
    }
    // Moving between the page (highlight blend) and a picture (solid
    // colour) switches straight over, so neither flashes the other's
    // colour; within a picture, black and white ease into each other
    if (!!pic !== dot.classList.contains('on-picture')) {
      dot.style.transition = 'none';
      dot.classList.toggle('on-picture', !!pic);
      dot.classList.toggle('on-dark', dark);
      void dot.offsetWidth;
      dot.style.transition = '';
    } else {
      dot.classList.toggle('on-dark', dark);
    }
    // Over a video, keep checking as it plays, fades and loops
    var overVideo = !!under && under.tagName === 'VIDEO';
    if (overVideo && !videoTimer) videoTimer = setInterval(check, 200);
    if (!overVideo && videoTimer) { clearInterval(videoTimer); videoTimer = null; }
  }

  window.addEventListener('pointermove', function (e) {
    pointerX = e.clientX;
    pointerY = e.clientY;
    if (!checkQueued) {
      checkQueued = true;
      requestAnimationFrame(check);
    }
  }, { passive: true });

  // The dot gets the plane's line boil. Its SVG is swapped in for the
  // background copy so the boil can reach its stroke, and the boil is
  // scaled to look the same on screen: the plane is ~0.42px per unit and
  // boils at strength 4, so its edges shift ~0.85px; the dot at 24px is
  // ~3.1px per unit, so it needs about a seventh of the strength, with the
  // noise stretched to match.
  if (calm || !window.IconMotion || !window.fetch) return;
  var NS = 'http://www.w3.org/2000/svg';
  var ratio = 0.4235 / (24 / 7.68582);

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
