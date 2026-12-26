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

  var CHAR = 34;        // ms between letters
  var SPACE = 24;       // extra beat at a space
  var NEW_LINE = 160;   // the pause at the line break
  var GIRL_BEAT = 360;  // typing waits this long while the girl peeks up
  var PLANE_BEAT = 420; // …and this long after the plane sets off
  var LEAD_IN = 250;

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

  // ---- The doodles, rigged for icon-motion.js ----
  // icon-motion.js was tuned on ellie-icons.html, which draws the doodles
  // 2.04× the size of the Figma exports used here (its eye spacing is 39
  // units to our 19.15). So its sizes are scaled down by K, and the points
  // it moves things about are measured on our drawings.
  var K = 2.0366;
  var BOIL = { fps: 10, strength: 4 / K, frequency: 0.028 * K };

  var GIRL = {
    viewBox: '0.54 0.78 54.399 67.337',  // Figma's frame around the tilted drawing
    pose: 'rotate(2.04 27.74 34.45)',     // the tilt she has in the design
    clipBottom: 70.5,                     // she peeks up from behind this line
    parts: { 'Vector 942': 'eye-l', 'Vector 943': 'eye-r', 'Vector 944': 'smile' },
    rig: {
      pivotX: 23.48, chinY: 52.81, footY: 65.58, // head tilts about her chin
      eyeL: [13.9, 29.95], eyeR: [33.05, 27.4], smile: [24.1, 30.55],
      rise: 175 / K
    }
  };

  var PLANE = {
    viewBox: '-1.87 -3.9485 61.55 48.517',
    pose: 'rotate(-12.59 28.905 20.31)',
    rig: {
      pivot: [28.905, 20.31],
      // icon-motion.js's flight path, at our scale
      path: 'M-340 230C-230 225-110 175-45 85C-22 45-6 12 0 0'.replace(/-?\d*\.?\d+/g, function (n) {
        return +(n / K).toFixed(2);
      })
    }
  };

  function svgEl(name, attrs) {
    var node = document.createElementNS('http://www.w3.org/2000/svg', name);
    Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    return node;
  }

  // Builds the layers icon-motion.js expects:
  //   boil (still; carries the filter) > [avatar-wrap (clip)] > avatar|plane (moves) > the tilted drawing
  // and labels the parts it animates on its own (eyes, smile).
  function rig(svg, spec, moving) {
    if (!svg) return null;
    svg.setAttribute('viewBox', spec.viewBox);
    var pose = svgEl('g', { transform: spec.pose });
    while (svg.firstChild) pose.appendChild(svg.firstChild);
    Object.keys(spec.parts || {}).forEach(function (id) {
      var path = pose.querySelector('[id="' + id + '"]');
      if (!path) return;
      var g = svgEl('g', { 'data-part': spec.parts[id] });
      path.parentNode.insertBefore(g, path);
      g.appendChild(path);
    });
    var mover = svgEl('g', { 'data-part': moving });
    mover.appendChild(pose);
    var host = svgEl('g', { 'data-part': 'boil' });
    if (spec.clipBottom) {
      var defs = svgEl('defs', {});
      var clip = svgEl('clipPath', { id: moving + '-peek', clipPathUnits: 'userSpaceOnUse' });
      clip.appendChild(svgEl('rect', { x: -200, y: -300, width: 460, height: 300 + spec.clipBottom }));
      defs.appendChild(clip);
      svg.appendChild(defs);
      var wrap = svgEl('g', { 'data-part': moving + '-wrap', 'clip-path': 'url(#' + moving + '-peek)' });
      wrap.appendChild(mover);
      host.appendChild(wrap);
    } else {
      host.appendChild(mover);
    }
    svg.appendChild(host);
    return svg;
  }

  // Starts the boil and each entrance at the moment the typing reaches it
  // (measured from when the typing began, in case the drawings were late)
  function animateDoodles(girl, plane, moments, typingStart) {
    var motion = window.IconMotion;
    if (!motion) return;
    var elapsed = (performance.now() - typingStart) / 1000;
    if (girl) {
      motion.boil(girl, BOIL);
      motion.peekaboo(girl, { delay: Math.max(0, moments.girl / 1000 - elapsed), rig: GIRL.rig, onVisible: false });
    }
    if (plane) {
      motion.boil(plane, BOIL);
      motion.flyIn(plane, { delay: Math.max(0, moments.plane / 1000 - elapsed), rig: PLANE.rig, onVisible: false });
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
          inlineSvg(hero.querySelector('.doodle-ellie img')).then(function (svg) { return rig(svg, GIRL, 'avatar'); }),
          inlineSvg(hero.querySelector('.doodle-plane img')).then(function (svg) { return rig(svg, PLANE, 'plane'); })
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
          entry.target.style.transitionDelay = (i * 90) + 'ms';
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
  // the window), it loads and starts, fading in over its still. It pauses
  // once it's mostly scrolled away and carries on when it's back in focus;
  // the gap between the two marks stops it flickering on and off at the
  // edge. Nothing starts before the cards' cue.
  var IN_FOCUS = 0.8;
  var OUT_OF_FOCUS = 0.25;
  var saveData = navigator.connection && navigator.connection.saveData;
  var videos = Array.prototype.slice.call(document.querySelectorAll('.card-video'));
  if (!calm && !saveData && videos.length && 'IntersectionObserver' in window) {
    var playVideo = function (video) {
      if (!video.getAttribute('src')) {
        video.preload = 'auto';
        video.src = video.dataset.src;
      }
      var playing = video.play();
      if (playing && playing.catch) playing.catch(function () {}); // autoplay refused: the still stays
    };

    videos.forEach(function (video) {
      video.muted = true;
      video.addEventListener('playing', function () { video.classList.add('is-playing'); });
    });

    cardsCue.then(function () {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          var video = entry.target.querySelector('.card-video');
          var view = entry.rootBounds ? entry.rootBounds.height : window.innerHeight;
          var shown = entry.intersectionRect.height / Math.min(entry.boundingClientRect.height, view);
          if (shown >= IN_FOCUS) playVideo(video);
          else if (shown < OUT_OF_FOCUS && !video.paused) video.pause();
        });
      }, { threshold: [0, 0.1, 0.25, 0.4, 0.6, 0.7, 0.8, 0.9, 1] });
      // Watch the card's frame, not the video, which can overhang it
      videos.forEach(function (video) { observer.observe(video.parentElement); });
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
