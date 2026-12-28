// Homepage motion (v3).
//
//   1. The headline types itself in, letter by letter. When the typing
//      reaches each doodle, icon-motion.js brings it in: the girl peeks
//      up, tilts, smiles and then blinks forever; the plane flies in
//      along a curve. Both keep a gentle line boil.
//   2. As the plane lands, the cards fade up.
//   3. Each card's video loads and starts only once it's in focus (about
//      80% on screen), fading in over its still, and pauses when it's
//      scrolled away.
//
// All of it is skipped for prefers-reduced-motion (and the videos for
// Save-Data); the page is complete without this script. Coming back to the
// page later in the same visit, 1 and 2 are skipped too: the page just
// cascades in from the top (index.html's <head> script decides; the
// cascade is in styles.css).

(function () {
  'use strict';

  var root = document.documentElement;
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  // Swaps an <img> of an SVG for the SVG itself, so its parts can move.
  // Resolves with the new <svg>, or null if it couldn't be fetched (the
  // drawing then just stays as it is).
  function inlineSvg(img) {
    if (!img) return Promise.resolve(null);
    var src = img.getAttribute('src');
    // Usually already on its way: the <head> script starts the fetch early
    var early = window.svgText && window.svgText[src];
    return (early || fetch(src).then(function (response) {
        if (!response.ok) throw new Error(response.status);
        return response.text();
      }))
      .then(function (text) {
        var parsed = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
        if (parsed.nodeName.toLowerCase() !== 'svg') throw new Error('not an svg');
        var svg = document.importNode(parsed, true);
        // Sized by its box in CSS, like the <img> was
        svg.removeAttribute('width');
        svg.removeAttribute('height');
        svg.removeAttribute('style');
        svg.setAttribute('class', img.getAttribute('class'));
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        img.replaceWith(svg);
        return svg;
      })
      .catch(function () { return null; });
  }

  // ---------------- 1. Headline ----------------

  // Quick and overlapping: each letter starts 14ms after the last but takes
  // 0.5s to fade (styles.css), so the line sweeps in as one soft wave
  // rather than letter by letter. The whole headline lands in ~1.4s.
  var CHAR = 14;        // ms between letters
  var SPACE = 10;       // extra beat at a space
  var NEW_LINE = 60;    // the pause at the line break
  var GIRL_BEAT = 120;  // typing waits this long as the girl starts to peek
  var PLANE_BEAT = 160; // …and this long as the plane sets off
  var LEAD_IN = 120;

  var typeEl = document.querySelector('.hero-type');
  var hero = typeEl && typeEl.closest('.hero');

  // Wraps every letter in a span with its own start time (--d), and gives
  // each doodle the time the typing reaches it. Spaces stay plain text so
  // the line wraps and spaces exactly as before. Returns those moments.
  function scheduleTyping() {
    var t = LEAD_IN;
    var moments = {};
    Array.prototype.slice.call(typeEl.childNodes).forEach(function (node) {
      if (node.nodeType === Node.TEXT_NODE) {
        var frag = document.createDocumentFragment();
        node.data.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) {
            frag.appendChild(document.createTextNode(part));
            t += SPACE;
            return;
          }
          Array.from(part).forEach(function (letter) {
            var span = document.createElement('span');
            span.className = 'ch';
            span.textContent = letter;
            span.style.setProperty('--d', t + 'ms');
            frag.appendChild(span);
            t += CHAR;
          });
        });
        node.replaceWith(frag);
      } else if (node.nodeName === 'BR') {
        t += NEW_LINE;
      } else if (node.classList && node.classList.contains('doodle')) {
        node.style.setProperty('--d', t + 'ms');
        if (node.classList.contains('doodle-ellie')) {
          moments.girl = t;
          t += GIRL_BEAT;
        } else {
          moments.plane = t;
          t += PLANE_BEAT;
        }
      }
    });
    moments.end = t;
    return moments;
  }

  // How far past each drawing its line boil reaches, as a share of the
  // drawing's size (icon-motion.js works the noise out over that whole
  // area, which Safari does on the CPU, so it's kept snug). The girl's
  // covers her peek-a-boo overshoot and head tilt (about 20 units above
  // and 17 to the side) plus her thickest line; the plane's applies once
  // it has landed (it needs the default, far wider, area while flying in).
  var BOIL_MARGIN = { girl: 0.4, plane: 0.25 };

  // ---- The doodles ----
  // Both drawings are ellie-icons.html's, already rigged for
  // icon-motion.js (the parts it animates are labelled data-part), and run
  // with its settings: a 10 fps line boil at strength 4, the girl's
  // peek-a-boo and the plane's fly-in. Each starts when the typing reaches
  // it (timed from when the typing began, in case they arrived late).
  function animateDoodles(girl, plane, moments, typingStart) {
    var motion = window.IconMotion;
    if (!motion) return;
    var elapsed = (performance.now() - typingStart) / 1000;
    if (girl) {
      motion.boil(girl, { fps: 10, strength: 4, margin: BOIL_MARGIN.girl });
      motion.peekaboo(girl, { delay: Math.max(0, moments.girl / 1000 - elapsed), onVisible: false });
    }
    if (plane) {
      // Room to boil all along its flight, then just around it once it's landed
      var planeBoil = motion.boil(plane, { fps: 10, strength: 4 });
      // Streamlined: one gentle curve whose last stretch runs along the
      // plane's own nose angle (-24.2°), so it glides straight into place
      // without swinging round to level out; quicker, easing to a stop,
      // with only a whisper of a wobble as it lands.
      motion.flyIn(plane, {
        delay: Math.max(0, moments.plane / 1000 - elapsed),
        onVisible: false,
        speed: 2,
        path: 'M-320 190C-230 175-90 40 0 0',
        ease: motion.ease.out,
        settle: 1.5,
        onDone: function () { planeBoil.region(BOIL_MARGIN.plane); }
      });
    }
  }

  // Back on this page later in the same visit, the doodles are simply
  // there, alive: the lines boil and the girl blinks, with no entrances
  function settleDoodles() {
    var motion = window.IconMotion;
    if (!motion) return;
    inlineSvg(hero.querySelector('.doodle-ellie img')).then(function (girl) {
      if (!girl) return;
      motion.boil(girl, { fps: 10, strength: 4, margin: BOIL_MARGIN.girl });
      // Her peek-a-boo, started long enough ago that it's over, leaves her blinking
      motion.peekaboo(girl, { delay: -10, onVisible: false });
    });
    inlineSvg(hero.querySelector('.doodle-plane img')).then(function (plane) {
      if (plane) motion.boil(plane, { fps: 10, strength: 4, margin: BOIL_MARGIN.plane });
    });
  }

  // Set by the <head> script when the intro has already played this visit
  var returning = root.classList.contains('intro-seen');

  // Resolves when the cards should come in
  var cardsCue;
  if (calm || !typeEl) {
    root.classList.remove('hero-pending');
    cardsCue = Promise.resolve();
  } else if (returning) {
    settleDoodles();
    cardsCue = Promise.resolve();
  } else {
    var moments = scheduleTyping();
    var doodlesReady = window.IconMotion
      ? Promise.all([
          inlineSvg(hero.querySelector('.doodle-ellie img')),
          inlineSvg(hero.querySelector('.doodle-plane img'))
        ])
      : Promise.resolve([null, null]);
    // Only the headline's own font, not every font on the page
    var fontsReady = document.fonts
      ? document.fonts.load('150 40px "TWK Lausanne"').catch(function () {})
      : null;
    // Start once the font and the doodles are in, or after 1.5s regardless
    cardsCue = Promise.race([Promise.all([fontsReady, doodlesReady]), wait(1500)])
      .then(function () {
        var typingStart = performance.now();
        hero.classList.add('is-typing');
        root.classList.remove('hero-pending');
        doodlesReady.then(function (svgs) { animateDoodles(svgs[0], svgs[1], moments, typingStart); });
        return wait(moments.plane);
      });
  }

  // ---------------- 2. Cards ----------------

  // Each card fades up the first time it's on screen; ones already on
  // screen when the cue comes arrive a beat apart, left to right. The
  // cards were hidden from the first paint by the <head> script;
  // cardsLive tells its fallback timer this script has taken over.
  var cards = document.querySelectorAll('.card');
  if (!calm && !returning && cards.length && 'IntersectionObserver' in window) {
    window.cardsLive = true;
    root.classList.add('reveal-ready');
    cardsCue.then(function () {
      var observer = new IntersectionObserver(function (entries) {
        entries.filter(function (e) { return e.isIntersecting; }).forEach(function (entry, i) {
          entry.target.style.transitionDelay = (i * 50) + 'ms';
          entry.target.classList.add('in-view');
          observer.unobserve(entry.target);
        });
      }, { threshold: 0.15 });
      cards.forEach(function (card) { observer.observe(card); });
    });
  }

  // ---------------- 3. Card videos ----------------

  // A video isn't loaded until someone's looking at it: once about 80% of
  // it is on screen (or, if it's taller than the window, it fills 80% of
  // the window), it loads, and plays once the cards have come in, fading
  // in over its still. The first row is in view on arrival, so it starts
  // loading straight away and is ready by the time the cards appear. A
  // video pauses once it's mostly scrolled away and carries on when it's
  // back; the gap between the two marks stops it flickering at the edge.
  // Everything plays a little slower than recorded, for a calmer pace.
  var IN_FOCUS = 0.8;
  var OUT_OF_FOCUS = 0.25;
  var VIDEO_SPEED = 0.75;
  var saveData = navigator.connection && navigator.connection.saveData;
  var videos = Array.prototype.slice.call(document.querySelectorAll('.card-video'));
  if (!calm && !saveData && videos.length && 'IntersectionObserver' in window) {
    var cueReached = false;
    var inFocus = new Set();

    // A video marked data-loop="fade" doesn't jump straight back to the
    // start: over its last moments the picture fades to white, rests there
    // while the video rewinds out of sight, then fades back in as it starts
    // again. The white is a layer over the picture (styles.css), which
    // takes its timings from here. The video keeps its loop attribute as a
    // fallback without JS; the script takes over.
    var LOOP_FADE_OUT = 1200; // ms fading to white
    var LOOP_REST = 300;      // ms held on white
    var LOOP_FADE_IN = 700;   // ms fading back in
    var resting = new Set();  // videos waiting on white, which restart themselves

    var fadeLoop = function (video) {
      var frame = video.parentElement;
      video.loop = false;
      frame.classList.add('loop-fade');
      frame.style.setProperty('--loop-out', LOOP_FADE_OUT + 'ms');
      frame.style.setProperty('--loop-in', LOOP_FADE_IN + 'ms');
      var fadeStart = 0; // when the fade to white began (0: not fading)
      var toWhite = function () {
        fadeStart = performance.now();
        frame.classList.add('is-white');
      };
      video.addEventListener('timeupdate', function () {
        if (fadeStart || !video.duration) return;
        // timeupdate only fires every ~250ms, so start a beat early to fit the whole fade in
        var msLeft = (video.duration - video.currentTime) / (video.playbackRate || 1) * 1000;
        if (msLeft <= LOOP_FADE_OUT + 250) toWhite();
      });
      video.addEventListener('ended', function () {
        if (!fadeStart) toWhite();
        resting.add(video);
        video.currentTime = 0;
        // Rest once the white has fully come in
        var faded = Math.max(0, fadeStart + LOOP_FADE_OUT - performance.now());
        setTimeout(function () {
          fadeStart = 0;
          resting.delete(video);
          frame.classList.remove('is-white');
          if (inFocus.has(video)) play(video); // else it starts when it's back in view
        }, faded + LOOP_REST);
      });
    };

    var play = function (video) {
      if (resting.has(video)) return;
      var playing = video.play();
      if (playing && playing.catch) playing.catch(function () {}); // autoplay refused: the still stays
    };

    videos.forEach(function (video) {
      video.muted = true;
      video.defaultPlaybackRate = VIDEO_SPEED;
      // Some browsers reset the rate when a source loads
      video.addEventListener('loadedmetadata', function () { video.playbackRate = VIDEO_SPEED; });
      video.addEventListener('playing', function () { video.classList.add('is-playing'); });
      if (video.dataset.loop === 'fade') fadeLoop(video);
    });

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var video = entry.target.querySelector('.card-video');
        var view = entry.rootBounds ? entry.rootBounds.height : window.innerHeight;
        var shown = entry.intersectionRect.height / Math.min(entry.boundingClientRect.height, view);
        if (shown >= IN_FOCUS) {
          if (!video.getAttribute('src')) {
            video.preload = 'auto';
            video.src = video.dataset.src;
          }
          inFocus.add(video);
          if (cueReached) play(video);
        } else if (shown < OUT_OF_FOCUS) {
          inFocus.delete(video);
          if (!video.paused) video.pause();
        }
      });
    }, { threshold: [0, 0.1, 0.25, 0.4, 0.6, 0.7, 0.8, 0.9, 1] });
    // Watch each card's frame, not the video, which can overhang it
    videos.forEach(function (video) { observer.observe(video.parentElement); });

    // When the cards come in, start whatever's already in focus
    cardsCue.then(function () {
      cueReached = true;
      inFocus.forEach(play);
    });
  }
})();
