/* The two scoreboards on the page. No libraries, no tracking, nothing leaves the browser. */
(function () {
  'use strict';
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var nl = document.documentElement.lang === 'nl';
  var NAMES = { a: 'Ann', b: 'Bob' };
  var WHAT = nl
    ? { 2: 'Takedown', 3: 'Guard pass', 4: 'Mount', adv: 'Advantage', pen: 'Straf', star: 'Highlight gemarkeerd', wins: ' WINT DOOR DQ', empty: 'Tik een punt aan: elke score wordt een bladwijzer in je video.', pause: 'PAUZE', start: 'START' }
    : { 2: 'Takedown', 3: 'Guard pass', 4: 'Mount', adv: 'Advantage', pen: 'Penalty', star: 'Highlight marked', wins: ' WINS BY DQ', empty: 'Tap a point: every score becomes a bookmark in your video.', pause: 'PAUSE', start: 'START' };

  function clockText(s) { return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function fresh() { return { a: { points: 0, adv: 0, pen: 0 }, b: { points: 0, adv: 0, pen: 0 }, result: null }; }
  function copy(s) { return JSON.parse(JSON.stringify(s)); }
  function other(side) { return side === 'a' ? 'b' : 'a'; }

  /* standard BJJ scoring, with the penalty ladder the app uses */
  function score(state, side, kind) {
    if (kind === 'adv') { state[side].adv += 1; return; }
    if (kind === 'pen') {
      state[side].pen += 1;
      var n = state[side].pen;
      if (n === 2) state[other(side)].adv += 1;
      if (n === 3) state[other(side)].points += 2;
      if (n >= 4) state.result = other(side);
      return;
    }
    state[side].points += Number(kind);
  }

  function Board(root) {
    var cells = {};
    root.querySelectorAll('[data-v]').forEach(function (el) { cells[el.getAttribute('data-v')] = el; });
    var toast = root.querySelector('.toast');
    var flash = root.querySelector('.flash');
    var result = root.querySelector('.result');
    var toastTimer = null;

    function put(key, value) {
      var el = cells[key];
      if (!el) return;
      var inner = el.firstElementChild || el;
      if (inner.textContent === String(value)) return;
      inner.textContent = value;
      if (el.firstElementChild) {
        el.classList.remove('bump');
        void el.offsetWidth;
        el.classList.add('bump');
      }
    }
    this.show = function (state, seconds) {
      ['a', 'b'].forEach(function (s) {
        put(s + '-points', state[s].points);
        put(s + '-adv', state[s].adv);
        put(s + '-pen', state[s].pen);
      });
      put('time', clockText(seconds));
      if (result) {
        result.hidden = !state.result;
        if (state.result) result.textContent = NAMES[state.result].toUpperCase() + WHAT.wins;
      }
    };
    this.announce = function (side, kind) {
      if (!toast) return;
      var label, badge, tone;
      if (kind === 'star') { badge = '★'; label = WHAT.star; tone = 'star'; }
      else {
        badge = kind === 'adv' ? 'ADV' : kind === 'pen' ? 'PEN' : '+' + kind;
        label = WHAT[kind] + ' · ' + NAMES[side];
        tone = kind === 'adv' ? 'gold' : kind === 'pen' ? 'red' : side === 'b' ? 'white' : '';
      }
      toast.className = 'toast ' + tone;
      toast.innerHTML = '';
      var b = document.createElement('b');
      b.textContent = badge;
      toast.appendChild(b);
      toast.appendChild(document.createTextNode(label));
      void toast.offsetWidth;
      toast.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toast.classList.remove('show'); }, 1700);
      if (kind === 'star' && flash) {
        flash.classList.remove('go');
        void flash.offsetWidth;
        flash.classList.add('go');
      }
    };
  }

  /* runs fn once a second, only while the element is on screen and the tab is visible */
  function whileVisible(el, fn) {
    var onScreen = !('IntersectionObserver' in window);
    if (!onScreen) {
      new IntersectionObserver(function (entries) { onScreen = entries[0].isIntersecting; }, { threshold: .25 }).observe(el);
    }
    setInterval(function () { if (onScreen && !document.hidden) fn(); }, 1000);
  }

  /* ---------- hero: a short match that plays by itself ---------- */
  var hero = document.querySelector('[data-board="hero"]');
  if (hero) {
    var board = new Board(hero);
    var rec = hero.querySelector('[data-rec]');
    var script = { 2: ['a', '2'], 5: ['b', 'adv'], 8: ['a', '3'], 11: [null, 'star'], 14: ['b', '2'], 17: ['a', '4'] };
    var tick = 0, state = fresh();
    if (reduced) {
      state.a.points = 9; state.b.points = 2; state.b.adv = 1;
      board.show(state, 401);
    } else {
      board.show(state, 420);
      whileVisible(hero, function () {
        tick += 1;
        if (tick > 22) { tick = 0; state = fresh(); }
        var step = script[tick];
        if (step) {
          if (step[1] !== 'star') score(state, step[0], step[1]);
          board.announce(step[0], step[1]);
        }
        board.show(state, 420 - tick);
        if (rec) rec.textContent = '00:' + ('0' + tick).slice(-2);
      });
    }
  }

  /* ---------- try it yourself ---------- */
  var demo = document.querySelector('[data-board="demo"]');
  if (demo) {
    var view = new Board(demo.querySelector('.screen'));
    var line = demo.querySelector('.timeline');
    var undo = demo.querySelector('[data-undo]');
    var play = demo.querySelector('[data-clock]');
    var keys = demo.querySelectorAll('[data-score], [data-star]');
    var match, seconds, running, history, chips;

    function chip(side, kind) {
      var el = document.createElement('span');
      var title;
      if (kind === 'star') { title = 'Highlight'; el.className = 'chip star'; }
      else if (kind === 'adv') { title = 'ADV ' + NAMES[side]; el.className = 'chip adv'; }
      else if (kind === 'pen') { title = 'PEN ' + NAMES[side]; el.className = 'chip pen'; }
      else { title = '+' + kind + ' ' + NAMES[side]; el.className = 'chip ' + side; }
      el.textContent = title;
      var t = document.createElement('small');
      t.textContent = clockText(seconds);
      el.appendChild(t);
      return el;
    }
    function render() {
      view.show(match, seconds);
      undo.disabled = history.length === 0;
      keys.forEach(function (k) { k.disabled = !!match.result; });
      play.textContent = running ? '❚❚ ' + WHAT.pause : '▶\uFE0E ' + WHAT.start;
      if (!chips) {
        line.innerHTML = '';
        var p = document.createElement('span');
        p.className = 'empty';
        p.textContent = WHAT.empty;
        line.appendChild(p);
      }
    }
    function tap(side, kind) {
      if (match.result) return;
      history.push(copy(match));
      if (kind !== 'star') score(match, side, kind);
      if (match.result) running = false;
      if (!chips) line.innerHTML = '';
      chips += 1;
      line.appendChild(chip(side, kind));
      line.scrollTo({ left: line.scrollWidth, behavior: reduced ? 'auto' : 'smooth' });
      view.announce(side, kind);
      render();
      if (navigator.vibrate) navigator.vibrate(8);
    }
    function reset() { match = fresh(); seconds = 420; running = false; history = []; chips = 0; render(); }

    demo.querySelectorAll('[data-score]').forEach(function (k) {
      k.addEventListener('click', function () {
        var v = k.getAttribute('data-score').split(':');
        if (!history.length && !running && seconds === 420) running = true;
        tap(v[0], v[1]);
      });
    });
    demo.querySelector('[data-star]').addEventListener('click', function () { tap(null, 'star'); });
    undo.addEventListener('click', function () {
      if (!history.length) return;
      match = history.pop();
      if (line.lastElementChild) line.removeChild(line.lastElementChild);
      chips -= 1;
      render();
    });
    play.addEventListener('click', function () { running = !running && !match.result && seconds > 0; render(); });
    demo.querySelector('[data-reset]').addEventListener('click', reset);
    reset();
    whileVisible(demo, function () {
      if (!running) return;
      seconds -= 1;
      if (seconds <= 0) { seconds = 0; running = false; }
      render();
    });
  }

  /* ---------- gentle reveal ---------- */
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
  }
})();
