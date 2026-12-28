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
  root.classList.add('custom-cursor'); // usually already set by the <head> script
  window.cursorLive = true;           // …which then knows not to undo it

  var CLICKABLE = 'a, button, [role="button"], input, select, textarea, label, [data-deck]';

  function moveTo(x, y, target) {
    dot.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    dot.classList.add('on');
    var hit = target && target.closest ? target.closest(CLICKABLE) : null;
    dot.classList.toggle('link', !!hit);
  }

  window.addEventListener('pointermove', function (e) {
    moveTo(e.clientX, e.clientY, e.target);
  }, { passive: true });

  window.addEventListener('pointerdown', function () { dot.classList.add('down'); });
  window.addEventListener('pointerup', function () { dot.classList.remove('down'); });

  // Hide the dot when the pointer leaves the window
  root.addEventListener('mouseleave', function () { dot.classList.remove('on'); });
  root.addEventListener('mouseenter', function () { dot.classList.add('on'); });

  // Moving between pages: a click on a link to another page here leaves
  // the pointer where it clicked, so the next page starts its dot right
  // there rather than waiting for the mouse to move (only if it arrives
  // within a few seconds; arriving any other way, such as the back
  // button, it waits for the pointer as usual).
  document.addEventListener('click', function (e) {
    var link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (link.target === '_blank' || link.origin !== location.origin || link.pathname === location.pathname) return;
    try {
      sessionStorage.setItem('cursor-at', JSON.stringify({ x: e.clientX, y: e.clientY, t: Date.now() }));
    } catch (err) {}
  });
  var arrival = null;
  try {
    arrival = JSON.parse(sessionStorage.getItem('cursor-at') || 'null');
    sessionStorage.removeItem('cursor-at');
  } catch (err) {}
  if (!arrival || !(Date.now() - arrival.t < 3000)) arrival = null;

  // Leaving the page, the dot goes, so one restored by the back button
  // doesn't sit where the pointer used to be
  window.addEventListener('pagehide', function () { dot.classList.remove('on'); });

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

  // A card's video, if this element is its still or the video itself
  // (the pointer lands on the still, since the video lets it through)
  function cardVideoOf(el) {
    if (el.tagName === 'VIDEO') return el;
    var frame = el.parentElement;
    return el.tagName === 'IMG' && frame ? frame.querySelector('video') : null;
  }

  // The picture actually showing at this element: a card's video only once
  // it's playing (until then its still shows through), else the element
  function pictureAt(el) {
    if (!el) return null;
    // A card picture under its loop's white layer (home.js) counts as page
    var frame = el.parentElement;
    if (frame && frame.classList.contains('loop-fade') &&
        +getComputedStyle(frame, '::after').opacity > 0.5) return null;
    var video = cardVideoOf(el);
    if (video) {
      if (video.classList.contains('is-playing') && video.readyState >= 2) return video;
      return frame ? frame.querySelector('img') : null;
    }
    // A slide thumbnail in a deck's overview is a canvas
    return el.tagName === 'IMG' || el.tagName === 'CANVAS' ? el : null;
  }

  // Average brightness (0-1) of the picture under the dot, allowing for
  // object-fit cropping; null if it can't be read
  function brightnessUnder(pic) {
    var box = pic.getBoundingClientRect();
    var w = pic.videoWidth || pic.naturalWidth || pic.width;
    var h = pic.videoHeight || pic.naturalHeight || pic.height;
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

  // Reading pixels back is the costly part (from a playing video most of
  // all, and in Safari especially), so within one picture it's done at
  // most every 100ms rather than on every move; arriving on a picture
  // reads it straight away
  var SAMPLE_EVERY = 100, lastSample = 0, lastPic = null;

  function check() {
    checkQueued = false;
    var under = document.elementFromPoint(pointerX, pointerY);
    var pic = pictureAt(under);
    var dark = dot.classList.contains('on-dark');
    if (pic) {
      var now = performance.now();
      if (pic !== lastPic || now - lastSample >= SAMPLE_EVERY) {
        lastSample = now;
        var level = brightnessUnder(pic);
        if (level !== null && level < DARK) dark = true;
        else if (level !== null && level > LIGHT) dark = false;
      }
    } else {
      dark = false;
    }
    lastPic = pic;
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
    // Over a card with a video, keep checking as it plays, fades and loops
    var overVideo = !!under && !!cardVideoOf(under);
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

  // Arriving from a link here: the dot starts where the pointer clicked
  if (arrival) {
    pointerX = arrival.x;
    pointerY = arrival.y;
    moveTo(pointerX, pointerY, document.elementFromPoint(pointerX, pointerY));
    check();
  }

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
      // The noise is worked out only just around the dot (half its size
      // on each side covers its thick stroke and the boil), not the
      // library's default wide area, which Safari would draw on the CPU
      window.IconMotion.boil(svg, { fps: 10, strength: 4 * ratio, frequency: 0.028 / ratio, margin: 0.5 });
    })
    .catch(function () {}); // the background copy stays
})();
