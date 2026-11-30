/*
 * MediLink pulse map: vanilla JS port of medlink-frontend/frontend/src/brand/pulse-engine.ts
 * (same geography, seed, PRNG, timeline and drawing, so the login theme and the welcome page show the same picture).
 * Spec: DESIGN-FIRST-IMPRESSION.md, "The pulse map".
 *
 * Theme-only addition: layout 'strip' (zoom on the Gulf of Tunis) for the ~140 px band on phones, and
 * layout 'theme' = 'hero' when the canvas is at least 300 px tall, otherwise 'strip'.
 *
 *   <canvas data-pulse-map="theme" aria-hidden="true"></canvas>   (auto-mounted)
 *   <canvas data-pulse-map="theme" data-pulse-glow="#30C7C0"></canvas>    (role colour for hospitals, rings, routes)
 *   var map = MediLinkPulse.createPulseMap(canvas, { layout: 'hero', glow: '#30C7C0' }); map.start(); ... map.destroy();
 *
 * Canvas 2D, devicePixelRatio aware (capped), requestAnimationFrame capped at 30 fps, pauses while the tab is
 * hidden or the canvas is off-screen, follows its CSS size with a ResizeObserver. prefers-reduced-motion draws
 * one still frame mid-moment (ring + 3 routes). Decorative: aria-hidden, no pointer events.
 */
(function () {
  'use strict';

  var brand = {
    arterialGlow: '#FF375F',
    oxygen: '#0A84FF',
    oxygenLight: '#64D2FF'
  };

  /* ---------------- Geography (real coordinates) ---------------- */
  var LAT_MAX = 37.2;
  var LAT_MIN = 35.6;
  var LNG_MIN = 9.7;
  var COS = Math.cos((((LAT_MAX + LAT_MIN) / 2) * Math.PI) / 180);
  var TUNIS = [36.8, 10.18];

  var COAST = [
    [37.05, 9.3], [37.18, 9.55], [37.24, 9.68], [37.33, 9.75], [37.35, 9.86], [37.3, 9.87], [37.27, 9.88],
    [37.25, 9.93], [37.26, 10.0], [37.27, 10.06], [37.22, 10.13], [37.18, 10.2], [37.18, 10.28], [37.13, 10.23],
    [37.08, 10.19], [37.02, 10.18], [36.96, 10.21], [36.91, 10.27], [36.9, 10.3], [36.88, 10.34], [36.85, 10.33],
    [36.81, 10.31], [36.78, 10.3], [36.75, 10.31], [36.72, 10.34], [36.7, 10.39], [36.71, 10.44], [36.72, 10.48],
    [36.76, 10.53], [36.82, 10.57], [36.88, 10.62], [36.93, 10.7], [36.98, 10.79], [37.03, 10.9], [37.05, 10.98],
    [37.08, 11.04], [37.03, 11.07], [36.95, 11.1], [36.85, 11.11], [36.78, 11.03], [36.7, 10.98], [36.62, 10.92],
    [36.57, 10.87], [36.5, 10.8], [36.45, 10.74], [36.41, 10.66], [36.4, 10.61], [36.36, 10.56], [36.3, 10.52],
    [36.2, 10.48], [36.1, 10.47], [36.03, 10.51], [35.94, 10.55], [35.87, 10.6], [35.83, 10.64], [35.79, 10.69],
    [35.77, 10.76], [35.78, 10.83], [35.72, 10.85], [35.65, 10.9], [35.55, 10.98], [35.45, 11.05]
  ];
  var LAND = COAST.concat([[35.3, 11.05], [35.3, 9.2], [37.05, 9.2]]);

  var HOSPITALS = [
    { name: 'Hôpital Charles Nicolle', at: [36.8024, 10.1625], need: 'A+' },
    { name: 'Hôpital Sahloul, Sousse', at: [35.8378, 10.595], need: 'AB+' },
    { name: 'Hôpital Abderrahmen Mami', at: [36.8625, 10.1956], need: 'B+' }
  ];

  var DEMO_DONORS = [
    [36.8065, 10.1815], [36.853, 10.195], [36.747, 10.215], [36.838, 10.237], [36.81, 10.14], [36.889, 10.324],
    [36.78, 10.18], [36.86, 10.16], [36.733, 10.283], [36.4, 10.616], [35.8256, 10.6084]
  ];

  var TOWNS = [
    [36.8, 10.17, 16, 0.05], [36.87, 10.17, 5, 0.03], [36.74, 10.23, 4, 0.03], [35.82, 10.6, 7, 0.04],
    [37.25, 9.85, 4, 0.04], [36.47, 10.72, 4, 0.04], [36.4, 10.58, 3, 0.03], [36.6, 10.5, 3, 0.04],
    [36.4, 10.14, 3, 0.05], [37.04, 9.67, 2, 0.04], [37.15, 9.79, 2, 0.03], [36.84, 11.07, 2, 0.03],
    [36.13, 10.38, 2, 0.05], [35.73, 10.58, 2, 0.03], [36.83, 9.84, 2, 0.04], [35.76, 10.8, 1, 0.02]
  ];

  var GROUPS = [
    ['O+', 0.39], ['A+', 0.3], ['B+', 0.17], ['AB+', 0.05], ['O-', 0.04], ['A-', 0.03], ['B-', 0.015], ['AB-', 0.005]
  ];

  function canGive(d, r) {
    var da = d.replace(/[+-]/, '');
    var ra = r.replace(/[+-]/, '');
    var aboOk = da === 'O' || da === ra || ra === 'AB';
    var rhOk = d.charAt(d.length - 1) === '-' || r.charAt(r.length - 1) === '+';
    return aboOk && rhOk;
  }

  /* ---------------- Small maths ---------------- */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function inPolygon(x, y, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var yi = poly[i][0], xi = poly[i][1], yj = poly[j][0], xj = poly[j][1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function easeOut(t) { return 1 - Math.pow(1 - clamp01(t), 3); }
  function smooth(a, b, t) { var x = clamp01((t - a) / (b - a)); return x * x * (3 - 2 * x); }
  function heartbeat(t) {
    var p = (t % 2400) / 2400;
    var k = [[0, 1], [0.08, 1.25], [0.18, 1], [0.26, 1.12], [0.38, 1], [1, 1]];
    for (var i = 1; i < k.length; i++) {
      if (p <= k[i][0]) {
        var p0 = k[i - 1][0], v0 = k[i - 1][1], p1 = k[i][0], v1 = k[i][1];
        var x = (p - p0) / (p1 - p0);
        return v0 + (v1 - v0) * (x * x * (3 - 2 * x));
      }
    }
    return 1;
  }

  /* ---------------- Engine ---------------- */
  var T = { ring: 1500, firstLight: 150, stagger: 110, routeGap: 120, route: 700, fadeFrom: 3300, fadeTo: 4500 };
  var MAX_LIT = 10;
  var STILL_AT = 2000;

  function createPulseMap(canvas, options) {
    options = options || {};
    var opts = {
      layout: options.layout || 'auto',
      insetTop: options.insetTop || 0,
      ringRadius: options.ringRadius || 120,
      extraDonors: options.extraDonors != null ? options.extraDonors : 60,
      seed: options.seed != null ? options.seed : 20250614,
      cycleMs: options.cycleMs || 5500,
      maxFps: options.maxFps || 30,
      maxDpr: options.maxDpr || 2,
      // Role colour for hospitals, rings and routes (theme: hospital teal, pharmacy green). Donors stay Oxygen blue.
      glow: /^#[0-9a-f]{6}$/i.test(options.glow || '') ? options.glow : brand.arterialGlow
    };
    var glowRgb = [1, 3, 5].map(function (i) { return parseInt(opts.glow.slice(i, i + 2), 16); }).join(',');
    var ctx = canvas.getContext('2d');
    canvas.style.pointerEvents = 'none';
    canvas.setAttribute('aria-hidden', 'true');

    /* Donors: the real ones plus seeded extras on land near towns. */
    var rand = mulberry32(opts.seed);
    function gauss() {
      var u = Math.max(rand(), 1e-9);
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
    }
    function pickGroup() {
      var r = rand();
      for (var i = 0; i < GROUPS.length; i++) if ((r -= GROUPS[i][1]) <= 0) return GROUPS[i][0];
      return 'O+';
    }
    var donors = DEMO_DONORS.map(function (at) {
      return { at: at, group: pickGroup(), phase: rand() * 6.283, speed: 0.6 + rand() * 0.8, x: 0, y: 0 };
    });
    var extra = 0;
    TOWNS.forEach(function (town) {
      for (var i = 0; i < town[2] && extra < opts.extraDonors; i++) {
        for (var tries = 0; tries < 12; tries++) {
          var at = [town[0] + gauss() * town[3], town[1] + (gauss() * town[3]) / COS];
          if (inPolygon(at[1], at[0], LAND)) {
            donors.push({ at: at, group: pickGroup(), phase: rand() * 6.283, speed: 0.6 + rand() * 0.8, x: 0, y: 0 });
            extra++;
            break;
          }
        }
      }
    });

    var cssW = 0, cssH = 0, dpr = 1, k = 1, ox = 0, oy = 0, ring = opts.ringRadius, scale = 1;
    function project(p) { return [ox + (p[1] - LNG_MIN) * COS * k, oy + (LAT_MAX - p[0]) * k]; }
    var hospitals = HOSPITALS.map(function (h) { return { name: h.name, at: h.at, need: h.need, x: 0, y: 0 }; });
    var staticLayer = null, glow = null, plans = [];

    function layout() {
      var rect = canvas.getBoundingClientRect();
      cssW = Math.round(rect.width) || canvas.clientWidth || canvas.width || 300;
      cssH = Math.round(rect.height) || canvas.clientHeight || canvas.height || 150;
      dpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);

      var regionH = LAT_MAX - LAT_MIN;
      var mode = opts.layout;
      if (mode === 'auto') mode = cssW / cssH >= 1.1 ? 'hero' : 'fit';
      if (mode === 'theme') mode = cssH >= 300 ? 'hero' : 'strip';
      if (mode === 'hero') {
        var fx = 0.65, fy = 0.26;
        k = Math.min((cssH * 1.14) / regionH, (cssW * (1 - fx) - 24) / ((11.12 - TUNIS[1]) * COS));
        ox = cssW * fx - (TUNIS[1] - LNG_MIN) * COS * k;
        oy = cssH * fy - (LAT_MAX - TUNIS[0]) * k;
      } else if (mode === 'strip') {
        // Theme-only: a short band on phones, zoomed on the Gulf of Tunis.
        k = Math.max(260, cssW * 1.15);
        ox = cssW * 0.5 - (TUNIS[1] - LNG_MIN) * COS * k;
        oy = cssH * 0.56 - (LAT_MAX - TUNIS[0]) * k;
      } else {
        var top = 37.32, bottom = 35.68, left = 9.62;
        var w = (11.16 - left) * COS;
        var h = top - bottom;
        var availH = cssH - opts.insetTop;
        k = Math.min((cssW * 0.94) / w, (availH * 0.96) / h);
        ox = (cssW - w * k) / 2 - (left - LNG_MIN) * COS * k;
        oy = opts.insetTop + (availH - h * k) / 2 - (LAT_MAX - top) * k;
      }
      scale = Math.max(0.6, Math.min(1.2, k / 600));
      ring = opts.ringRadius * scale;

      donors.forEach(function (d) { var p = project(d.at); d.x = p[0]; d.y = p[1]; });
      hospitals.forEach(function (ho) { var p = project(ho.at); ho.x = p[0]; ho.y = p[1]; });

      plans = hospitals.map(function (ho) {
        var ranked = donors
          .filter(function (d) { return canGive(d.group, ho.need); })
          .map(function (d) { return { d: d, dist: Math.hypot(d.x - ho.x, d.y - ho.y) }; })
          .sort(function (a, b) { return a.dist - b.dist; });
        var minRoute = ring * 0.45;
        var far = ranked.filter(function (r) { return r.dist >= minRoute; });
        function angle(r) { return Math.atan2(r.d.y - ho.y, r.d.x - ho.x); }
        function apart(a, b) { return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))); }
        var routes = [];
        far.forEach(function (r) {
          if (routes.length < 3 && routes.every(function (q) { return apart(angle(q), angle(r)) > 0.9; })) routes.push(r);
        });
        far.forEach(function (r) { if (routes.length < 3 && routes.indexOf(r) < 0) routes.push(r); });
        var lit = ranked.filter(function (r) { return r.dist <= ring; }).slice(0, MAX_LIT);
        routes.forEach(function (r) { if (lit.indexOf(r) < 0) lit.push(r); });
        lit.sort(function (a, b) { return a.dist - b.dist; });
        return { lit: lit, routes: routes.map(function (r) { return r.d; }) };
      });

      buildStatic();
    }

    function makeCanvas(w, h) {
      var c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }

    function buildStatic() {
      staticLayer = makeCanvas(canvas.width, canvas.height);
      var s = staticLayer.getContext('2d');
      if (!s) {
        staticLayer = null;
      } else {
        s.setTransform(dpr, 0, 0, dpr, 0, 0);
        var poly = LAND.map(function (p) { var q = project(p); return [q[1], q[0]]; });
        var step = Math.max(9, Math.round(12 * scale));
        s.fillStyle = 'rgba(255,255,255,.05)';
        s.beginPath();
        var r = 1.25 * Math.max(scale, 0.8);
        for (var y = step / 2; y < cssH; y += step) {
          for (var x = step / 2; x < cssW; x += step) {
            if (inPolygon(x, y, poly)) {
              s.moveTo(x + r, y);
              s.arc(x, y, r, 0, Math.PI * 2);
            }
          }
        }
        s.fill();

        s.strokeStyle = 'rgba(255,255,255,.14)';
        s.lineWidth = 1.25;
        s.lineJoin = 'round';
        s.lineCap = 'round';
        s.beginPath();
        COAST.forEach(function (p, i) {
          var q = project(p);
          if (i === 0) s.moveTo(q[0], q[1]); else s.lineTo(q[0], q[1]);
        });
        s.stroke();
      }

      var size = Math.round(64 * dpr);
      glow = makeCanvas(size, size);
      var g = glow.getContext('2d');
      if (g) {
        var grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        grad.addColorStop(0, 'rgba(' + glowRgb + ',.55)');
        grad.addColorStop(0.35, 'rgba(' + glowRgb + ',.18)');
        grad.addColorStop(1, 'rgba(' + glowRgb + ',0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, size, size);
      } else {
        glow = null;
      }
    }

    function routePoint(ax, ay, bx, by, t) {
      var mx = (ax + bx) / 2, my = (ay + by) / 2;
      var dx = bx - ax, dy = by - ay;
      var cx = mx - dy * 0.18, cy = my + dx * 0.18;
      var u = 1 - t;
      return [u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by];
    }

    function draw(now, still) {
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (staticLayer) ctx.drawImage(staticLayer, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var cycle = opts.cycleMs;
      var index = still ? 0 : Math.floor(now / cycle) % hospitals.length;
      var tau = still ? STILL_AT : now % cycle;
      var h = hospitals[index];
      var plan = plans[index];
      var fade = 1 - smooth(T.fadeFrom, T.fadeTo, tau);

      var litLevel = new Map();
      if (plan) {
        plan.lit.forEach(function (r, i) {
          var onset = T.firstLight + i * T.stagger;
          litLevel.set(r.d, smooth(onset, onset + 260, tau) * fade);
        });
      }
      var baseR = 2.5 * Math.max(scale, 0.85);
      for (var i = 0; i < donors.length; i++) {
        var d = donors[i];
        var lit = litLevel.get(d) || 0;
        var tw = still ? 0 : Math.sin(now * 0.0012 * d.speed + d.phase) * 0.12;
        var r = baseR + (4 - 2.5) * lit;
        if (lit > 0.01) {
          ctx.globalAlpha = 0.22 * lit;
          ctx.fillStyle = brand.oxygenLight;
          ctx.beginPath();
          ctx.arc(d.x, d.y, r + 3.5 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = Math.min(1, 0.55 + tw + 0.45 * lit);
        ctx.fillStyle = lit > 0.5 ? brand.oxygenLight : brand.oxygen;
        ctx.beginPath();
        ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (h && plan) {
        var rp = still ? 0.72 : tau / T.ring;
        if (rp > 0 && rp < 1) {
          ctx.globalAlpha = still ? 0.42 : 0.9 * Math.pow(1 - rp, 1.3);
          ctx.strokeStyle = opts.glow;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(h.x, h.y, ring * easeOut(rp), 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        var routeStart = T.firstLight + 3 * T.stagger + 150;
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        plan.routes.forEach(function (dn, j) {
          var p = easeOut((tau - routeStart - j * T.routeGap) / T.route);
          if (p <= 0 || fade <= 0) return;
          var grad = ctx.createLinearGradient(dn.x, dn.y, h.x, h.y);
          grad.addColorStop(0, brand.oxygenLight);
          grad.addColorStop(1, opts.glow);
          ctx.strokeStyle = grad;
          ctx.globalAlpha = 0.95 * fade;
          ctx.beginPath();
          ctx.moveTo(dn.x, dn.y);
          var steps = 24;
          for (var s = 1; s <= steps; s++) {
            var q = routePoint(dn.x, dn.y, h.x, h.y, (s / steps) * p);
            ctx.lineTo(q[0], q[1]);
          }
          ctx.stroke();
        });
        ctx.globalAlpha = 1;
      }

      var arrive = T.firstLight + 3 * T.stagger + 150 + 2 * T.routeGap + T.route;
      for (var hi = 0; hi < hospitals.length; hi++) {
        var ho = hospitals[hi];
        var beat = still ? 1 : heartbeat(now + hi * 800);
        var flash = hi === index ? (still ? 0.6 : smooth(arrive - 60, arrive + 120, tau) * (1 - smooth(arrive + 120, arrive + 900, tau))) : 0;
        if (glow) {
          var gs = (44 + 20 * flash) * beat * Math.max(scale, 0.8);
          ctx.globalAlpha = 0.85 + 0.15 * flash;
          ctx.drawImage(glow, ho.x - gs / 2, ho.y - gs / 2, gs, gs);
        }
        if (flash > 0.01) {
          ctx.globalAlpha = 0.6 * flash;
          ctx.strokeStyle = opts.glow;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(ho.x, ho.y, (8 + 10 * (1 - flash)) * beat, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = opts.glow;
        ctx.beginPath();
        ctx.arc(ho.x, ho.y, 5 * beat * Math.max(scale, 0.8), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    /* ---------------- Loop, visibility and motion preference ---------------- */
    var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    function reduced() {
      return options.reducedMotion != null ? options.reducedMotion : !!(motionQuery && motionQuery.matches);
    }
    var wanted = false, onScreen = true, pageVisible = document.visibilityState !== 'hidden';
    var raf = 0, last = 0, origin = -1, laidOut = false;

    function ensureLayout() { if (!laidOut) { layout(); laidOut = true; } }
    function shouldRun() { return wanted && onScreen && pageVisible && !reduced(); }
    function frame(now) {
      raf = 0;
      if (!shouldRun()) return;
      raf = requestAnimationFrame(frame);
      if (now - last < 1000 / opts.maxFps - 2) return;
      last = now;
      if (origin < 0) origin = now;
      draw(now - origin);
    }
    function sync() {
      if (shouldRun()) { if (!raf) raf = requestAnimationFrame(frame); }
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }
    function renderStill() { ensureLayout(); draw(0, true); }
    function onVisibility() { pageVisible = document.visibilityState !== 'hidden'; sync(); }
    function onMotionChange() { if (wanted && reduced()) renderStill(); sync(); }

    var resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(function () { layout(); laidOut = true; if (!shouldRun()) renderStill(); })
      : null;
    var intersectionObserver = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(function (entries) {
          onScreen = entries.some(function (e) { return e.isIntersecting; });
          sync();
        })
      : null;
    if (resizeObserver) resizeObserver.observe(canvas);
    if (intersectionObserver) intersectionObserver.observe(canvas);
    document.addEventListener('visibilitychange', onVisibility);
    if (motionQuery && motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionChange);

    return {
      start: function () { wanted = true; ensureLayout(); if (reduced()) renderStill(); sync(); },
      stop: function () { wanted = false; sync(); },
      renderStill: renderStill,
      destroy: function () {
        wanted = false;
        sync();
        if (resizeObserver) resizeObserver.disconnect();
        if (intersectionObserver) intersectionObserver.disconnect();
        document.removeEventListener('visibilitychange', onVisibility);
        if (motionQuery && motionQuery.removeEventListener) motionQuery.removeEventListener('change', onMotionChange);
        staticLayer = null;
        glow = null;
      }
    };
  }

  window.MediLinkPulse = { createPulseMap: createPulseMap, canGive: canGive, COAST: COAST, HOSPITALS: HOSPITALS };

  function auto() {
    var nodes = document.querySelectorAll('canvas[data-pulse-map]');
    for (var i = 0; i < nodes.length; i++) {
      createPulseMap(nodes[i], {
        layout: nodes[i].getAttribute('data-pulse-map') || 'theme',
        glow: nodes[i].getAttribute('data-pulse-glow') || undefined
      }).start();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto);
  else auto();
})();
