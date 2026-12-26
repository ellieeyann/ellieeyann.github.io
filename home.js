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
//   4. In the footer, Muji plays with her yarn: she bats it away, chases
//      it, swats it back, and runs home after it.
//
// All of it is skipped for prefers-reduced-motion (and the videos for
// Save-Data); the page is complete without this script.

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
    return fetch(img.getAttribute('src'))
      .then(function (response) {
        if (!response.ok) throw new Error(response.status);
        return response.text();
      })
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
      motion.boil(girl, { fps: 10, strength: 4 });
      motion.peekaboo(girl, { delay: Math.max(0, moments.girl / 1000 - elapsed), onVisible: false });
    }
    if (plane) {
      motion.boil(plane, { fps: 10, strength: 4 });
      motion.flyIn(plane, { delay: Math.max(0, moments.plane / 1000 - elapsed), onVisible: false });
    }
  }

  // Resolves when the cards should come in
  var cardsCue;
  if (calm || !typeEl) {
    root.classList.remove('hero-pending');
    cardsCue = Promise.resolve();
  } else {
    var moments = scheduleTyping();
    var doodlesReady = window.IconMotion
      ? Promise.all([
          inlineSvg(hero.querySelector('.doodle-ellie img')),
          inlineSvg(hero.querySelector('.doodle-plane img'))
        ])
      : Promise.resolve([null, null]);
    var fontsReady = document.fonts ? document.fonts.ready : null;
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
  // screen when the cue comes arrive a beat apart, left to right
  var cards = document.querySelectorAll('.card');
  if (!calm && cards.length && 'IntersectionObserver' in window) {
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
  var VIDEO_SPEED = 0.85;
  var saveData = navigator.connection && navigator.connection.saveData;
  var videos = Array.prototype.slice.call(document.querySelectorAll('.card-video'));
  if (!calm && !saveData && videos.length && 'IntersectionObserver' in window) {
    var cueReached = false;
    var inFocus = new Set();

    var play = function (video) {
      var playing = video.play();
      if (playing && playing.catch) playing.catch(function () {}); // autoplay refused: the still stays
    };

    videos.forEach(function (video) {
      video.muted = true;
      video.defaultPlaybackRate = VIDEO_SPEED;
      // Some browsers reset the rate when a source loads
      video.addEventListener('loadedmetadata', function () { video.playbackRate = VIDEO_SPEED; });
      video.addEventListener('playing', function () { video.classList.add('is-playing'); });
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

  // ---------------- 4. Muji and the yarn ----------------

  var mark = document.querySelector('.footer-mark');
  if (!calm && mark && Element.prototype.animate) {
    var muji = mark.querySelector('.muji');       // where she is
    var turn = mark.querySelector('.muji-turn');  // which way she faces
    var body = mark.querySelector('.muji-body');  // hops, wiggles, pounces
    var yarn = mark.querySelector('.yarn');       // where the yarn is
    var ball = null;                              // the spinning part

    var BALL_RADIUS = 16;  // px; how far the ball rolls per radian of spin
    var MAX_TRAVEL = 330;  // px; keeps her well clear of the links

    var catX = 0, facing = 1, yarnX = 0, spin = 0;

    // Runs a Web Animation and keeps its end state as the element's style
    function run(el, frames, options) {
      var anim = el.animate(frames, Object.assign({ fill: 'forwards' }, options));
      return anim.finished.then(function () {
        try { anim.commitStyles(); } catch (e) {}
        anim.cancel();
      });
    }

    // How far the yarn can roll: a fixed stretch on desktop (the page is
    // laid out at 1512px), and whatever's free beside the mark on phones
    function travel() {
      if (document.body.style.zoom) return MAX_TRAVEL;
      var free = mark.parentElement.clientWidth - mark.offsetWidth - 16;
      return Math.max(0, Math.min(MAX_TRAVEL, free));
    }

    // Rear in the air, then rocking side to side about the front paws
    function wiggle() {
      body.style.transformOrigin = '85% 100%';
      return run(body, [
        { transform: 'none' },
        { transform: 'rotate(3deg)' },
        { transform: 'rotate(-3deg)' },
        { transform: 'rotate(3deg)' },
        { transform: 'rotate(-2deg)' },
        { transform: 'none' }
      ], { duration: 560, easing: 'ease-in-out' });
    }

    // Rears up and strikes forward. Resolves the moment the paws land.
    function pounce() {
      body.style.transformOrigin = '20% 100%';
      run(body, [
        { transform: 'none', offset: 0 },
        { transform: 'translateX(2px) rotate(-12deg)', offset: 0.35 },
        { transform: 'translateX(12px) rotate(4deg)', offset: 0.6 },
        { transform: 'none', offset: 1 }
      ], { duration: 440, easing: 'ease-out' });
      return wait(260);
    }

    // Bounds along to x with little hops (she has one pose, so the hop
    // and a stretch-and-tilt carry the run)
    function dash(toX, duration) {
      var hops = Math.max(2, Math.round(duration / 190));
      body.style.transformOrigin = '50% 100%';
      run(body, [
        { transform: 'none' },
        { transform: 'translateY(-6px) rotate(-5deg) scale(1.05, 0.97)', offset: 0.4 },
        { transform: 'translateY(-2px) rotate(2deg)', offset: 0.75 },
        { transform: 'none' }
      ], { duration: duration / hops, iterations: hops });
      var fromX = catX;
      catX = toX;
      return run(muji, [
        { transform: 'translateX(' + fromX + 'px)' },
        { transform: 'translateX(' + toX + 'px)' }
      ], { duration: duration, easing: 'cubic-bezier(0.45, 0, 0.55, 1)' });
    }

    // Turns around (a quick squash through edge-on)
    function about() {
      var from = facing;
      facing = -facing;
      return run(turn, [
        { transform: 'scaleX(' + from + ')' },
        { transform: 'scaleX(' + facing + ')' }
      ], { duration: 220, easing: 'ease-in-out' });
    }

    // Rolls the yarn to x, slowing to a stop, the ball spinning to match
    function roll(toX, duration) {
      var fromX = yarnX;
      var fromSpin = spin;
      yarnX = toX;
      spin = fromSpin + (toX - fromX) / BALL_RADIUS * 180 / Math.PI;
      var easing = 'cubic-bezier(0.15, 0.7, 0.3, 1)';
      if (ball) {
        run(ball, [
          { transform: 'rotate(' + fromSpin + 'deg)' },
          { transform: 'rotate(' + spin + 'deg)' }
        ], { duration: duration, easing: easing });
      }
      return run(yarn, [
        { transform: 'translateX(' + fromX + 'px)' },
        { transform: 'translateX(' + toX + 'px)' }
      ], { duration: duration, easing: easing });
    }

    // Resolves once the footer is on screen (the loop rests while it isn't)
    var onScreen = false, wakers = [];
    new IntersectionObserver(function (entries) {
      onScreen = entries[0].isIntersecting;
      if (onScreen) wakers.splice(0).forEach(function (wake) { wake(); });
    }).observe(mark);
    function whenOnScreen() {
      return onScreen ? Promise.resolve() : new Promise(function (wake) { wakers.push(wake); });
    }

    // One play bout, ending where it started (yarn home, Muji facing it)
    function bout() {
      var distance = travel();
      if (distance < 40) return wait(4000); // no room to play
      var rollingBack;
      return whenOnScreen()
        .then(wiggle)
        .then(pounce)
        .then(function () {
          roll(distance, 1500);   // batted away…
          return wait(420);
        })
        .then(function () { return dash(distance, 1200); })  // …chased…
        .then(function () { return wait(250); })
        .then(wiggle)
        .then(pounce)
        .then(function () {
          rollingBack = roll(0, 1600);  // …swatted back behind her…
          return wait(450);
        })
        .then(about)
        .then(function () { return dash(0, 1250); })  // …and chased home
        .then(function () { return rollingBack; })
        .then(function () { return wait(200); })
        .then(about)
        .then(function () { return wait(1800); });
    }

    // The yarn's string and ball are one stroke in the drawing; split them
    // so only the ball spins: the stroke is drawn twice, once masked to
    // outside the ball (the string, which stays put) and once clipped to
    // inside it (the ball's outline, which spins with the strands).
    function rigYarn(svg) {
      if (!svg) return;
      var ns = 'http://www.w3.org/2000/svg';
      var stroke = svg.querySelector('[id="Vector 1040"]');
      if (!stroke) return;
      var cx = 70.3, cy = 16.9, r = 17;
      function el(name, attrs) {
        var node = document.createElementNS(ns, name);
        Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
        return node;
      }
      var defs = el('defs', {});
      var mask = el('mask', { id: 'yarn-string-mask', maskUnits: 'userSpaceOnUse', x: -10, y: -10, width: 120, height: 60 });
      mask.appendChild(el('rect', { x: -10, y: -10, width: 120, height: 60, fill: 'white' }));
      mask.appendChild(el('circle', { cx: cx, cy: cy, r: r, fill: 'black' }));
      var clip = el('clipPath', { id: 'yarn-ball-clip' });
      clip.appendChild(el('circle', { cx: cx, cy: cy, r: r }));
      defs.appendChild(mask);
      defs.appendChild(clip);
      svg.insertBefore(defs, svg.firstChild);

      var group = stroke.parentNode;
      var string = el('g', { mask: 'url(#yarn-string-mask)' });
      string.appendChild(stroke.cloneNode(true));
      var spinner = el('g', { class: 'yarn-ball' });
      var outline = el('g', { 'clip-path': 'url(#yarn-ball-clip)' });
      group.insertBefore(string, stroke);
      group.insertBefore(spinner, stroke);
      outline.appendChild(stroke);
      spinner.appendChild(outline);
      // The strands inside the ball
      Array.prototype.slice.call(group.querySelectorAll('path')).forEach(function (path) {
        if (!spinner.contains(path) && !string.contains(path)) spinner.appendChild(path);
      });
      ball = spinner;
    }

    inlineSvg(mark.querySelector('.yarn-img')).then(rigYarn).then(function () {
      return cardsCue;
    }).then(function loop() {
      return bout().then(loop);
    });
  }
})();
