// Главная: таймер на первом экране, комплексы, турнир. Общее (шапка, переключатели, степперы, ролики) — ui.js.
// Спека — docs/infrastructure/site.md, «Главная». Слова — window.FITMER_T (build_home.py), счётчик — landing.js.
(function () {
  var T = window.FITMER_T || {}, MODES = ['tabata', 'emom', 'amrap', 'fortime'], READY = 10;
  var UI = window.FITMER_UI, $ = UI.$, all = UI.all, mmss = UI.mmss, calm = UI.calm, smooth = UI.smooth, choose = UI.choose, stepper = UI.stepper, swap = UI.swap, each = UI.each, two = UI.two;
  function fill(s, v) { return s.replace(/\{(\w)\}/g, function (_, k) { return v[k]; }); }

  // ---------- звук ----------
  // Часы таймера — AudioContext, сигналы ставятся в очередь на старте: голос не отстаёт от цифр даже в фоновой вкладке.
  var CUES = ['get_ready', 'work', 'rest', 'halfway', '3', '2', '1', 'done'];
  var ac = null, gain = null, buffers = {}, queued = [];
  function load() {
    return Promise.all(CUES.map(function (c) { return [c, T.voice + c + '.mp3']; }).concat([['gong', T.gong]]).map(function (u) {
      if (buffers[u[0]]) return null;
      return fetch(u[1]).then(function (r) { return r.arrayBuffer(); })
        .then(function (b) { return new Promise(function (ok, no) { ac.decodeAudioData(b, ok, no); }); })
        .then(function (b) { buffers[u[0]] = b; }).catch(function () {});
    }));
  }
  function cue(name, at) {
    if (!buffers[name] || at < ac.currentTime - .05) return;
    var s = ac.createBufferSource();
    s.buffer = buffers[name]; s.connect(gain); s.start(Math.max(at, ac.currentTime));
    queued.push(s);
  }
  function hush() { queued.forEach(function (s) { try { s.stop(); } catch (e) {} }); queued = []; }

  // ---------- таймер ----------
  var WORDS = { ready: T.lg_ready, work: T.lg_work, rest: T.lg_rest };
  function lower(s) { return T.lang === 'de' ? s : s.toLocaleLowerCase(T.lang); } // в немецком существительные с большой буквы
  var st = $('[data-timer]'), pageTitle = document.title;
  function q(k) { return $('[data-t=' + k + ']', st); }
  var ui = {};
  ['clock', 'track', 'say', 'live', 'modes', 'next', 'tap', 'undo', 'fin', 'go', 'reset', 'snd', 'full'].forEach(function (k) { ui[k] = q(k); });
  var v = { mode: 'tabata', work: 20, rest: 10, rounds: 8, min: 12 }, state = 'idle', sound = true;
  var phases = [], total = 0, t0 = 0, shown = -1, laps = 0, lapAt = 0, said = '', wod = '', raf = 0, lock = null, set = {};

  all('.step', st).forEach(function (s) { set[s.dataset.k] = stepper(s, function (n) { v[s.dataset.k] = n; wod = ''; prepare(); }); });

  function plan() {
    var p = [{ k: 'ready', s: READY }], i;
    if (v.mode === 'tabata') for (i = 1; i <= v.rounds; i++) p.push({ k: 'work', s: v.work, r: i }, { k: 'rest', s: v.rest, r: i });
    else if (v.mode === 'emom') for (i = 1; i <= v.rounds; i++) p.push({ k: 'work', s: 60, r: i });
    else p.push({ k: 'work', s: v.min * 60, up: v.mode === 'fortime' });
    return p;
  }
  function bars() { UI.bars(ui.track, phases.map(function (p) { return [{ ready: 'g', work: 'w', rest: 'r' }[p.k], (p.k === 'ready' ? Math.max(p.s, total * .012) : p.s) / total * 100]; })); }
  function say(t) { said = t; swap(ui.say, t); }
  function put(t) { UI.clock(ui.clock, t); }
  function label(t, pause) {
    var lb = $('.lb', ui.go), s = swap(lb, t);
    ui.go.classList.toggle('pause', !!pause);
    if (s) lb.style.setProperty('--lw', s.offsetWidth + 1 + 'px');
  }
  function lapsOn(on) { var l = ui.tap.parentNode; l.classList.toggle('on', on); l.inert = !on; }
  function drawLaps() { $('b', ui.tap).textContent = laps; ui.undo.disabled = !laps; }
  function wake(on) {
    if (on && navigator.wakeLock && !document.hidden) navigator.wakeLock.request('screen').then(function (l) { if (lock) lock.release(); if (state === 'run') lock = l; else l.release(); }, function () {});
    if (!on && lock) { lock.release(); lock = null; }
  }

  function prepare() {
    cancelAnimationFrame(raf); hush(); wake(false);
    state = 'idle'; shown = -1; laps = 0; lapAt = 0;
    phases = plan(); total = phases.reduce(function (a, p) { return a + p.s; }, 0);
    bars(); drawLaps();
    st.classList.remove('p-rest', 'p-ready', 'p-done', 'live', 'ends'); st.classList.add('idle');
    st.dataset.mode = v.mode;
    all('[data-show]', st).forEach(function (s) { var off = s.dataset.show.split(' ').indexOf(v.mode) < 0; s.classList.toggle('off', off); s.inert = off; });
    lapsOn(false);
    ui.go.parentNode.classList.remove('on');
    put(v.mode === 'fortime' ? '0:00' : mmss(total - READY));
    label(T.tm_start); ui.live.textContent = '';
    say((wod ? wod + '. ' : '') + { tabata: fill(T.tm_tabata, { w: v.work, r: v.rest, n: v.rounds }), emom: T.nd_emom, amrap: T.nd_amrap, fortime: fill(T.tm_cap, { t: mmss(v.min * 60) }) }[v.mode]);
    document.title = pageTitle;
  }
  function pick(mode) {
    v.mode = mode; wod = '';
    v.rounds = mode === 'emom' ? 10 : 8; v.min = mode === 'fortime' ? 15 : 12;
    set.rounds(v.rounds); set.min(v.min);
    choose(ui.modes, MODES.indexOf(mode)); prepare();
  }

  function fanfare(at) { cue('gong', at); cue('done', at + .9); }
  function schedule() {
    hush();
    var at = t0;
    phases.forEach(function (p) {
      cue(p.k === 'ready' ? 'get_ready' : p.k, at);
      if (v.mode === 'amrap' && p.k === 'work' && p.s >= 120) cue('halfway', at + p.s / 2);
      if (p.s >= 5) [3, 2, 1].forEach(function (n) { cue('' + n, at + p.s - n); });
      at += p.s;
    });
    fanfare(at);
  }
  function running() { state = 'run'; label(T.tm_pause, true); wake(true); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); }
  function paused() { state = 'pause'; label(T.tm_resume); wake(false); cancelAnimationFrame(raf); }
  function toggle() {
    if (state === 'done') prepare();
    if (state === 'run') { paused(); ac.suspend(); return; }
    if (state === 'pause') { ac.resume().then(function () { if (state === 'pause') running(); }); return; }
    if (state !== 'idle') return;
    state = 'loading';
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      gain = ac.createGain(); gain.gain.value = sound ? 1 : 0; gain.connect(ac.destination);
      // Звонок или блокировка экрана на iPhone глушат контекст: честно показываем паузу.
      ac.onstatechange = function () { if (state === 'run' && ac.state !== 'running') paused(); };
    }
    // Голос ждём не дольше 1,5 с: на плохой сети важнее начать, опоздавший подключится на ходу.
    var voice = load(), begun = false;
    voice.then(function () { if (begun && (state === 'run' || state === 'pause')) schedule(); });
    Promise.all([ac.resume(), Promise.race([voice, new Promise(function (r) { setTimeout(r, 1500); })])]).then(function () {
      if (state !== 'loading') return;
      begun = true; t0 = ac.currentTime + .05; shown = -1;
      schedule();
      st.classList.remove('idle'); st.classList.add('live'); ui.go.parentNode.classList.add('on');
      running(); draw(); event('start');
    }).catch(function () { state = 'idle'; });
  }
  function finish(early) {
    var spent = Math.min(v.min * 60, Math.max(0, Math.floor(ac.currentTime - t0 - READY))), counted = v.mode === 'amrap' && laps;
    state = 'done'; cancelAnimationFrame(raf); wake(false);
    if (early) { hush(); ac.resume(); fanfare(ac.currentTime + .05); }
    st.classList.remove('p-rest', 'p-ready', 'live', 'ends'); st.classList.add('p-done');
    put(v.mode === 'fortime' ? mmss(spent) : counted ? String(laps) : '0:00');
    say(v.mode === 'fortime' ? (early ? T.tm_time : T.tm_cap_over) : counted ? T.tm_rounds_done : T.tm_done);
    ui.live.textContent = said; lapsOn(false);
    label(T.tm_again); ui.go.focus({ preventScroll: true });
    document.title = pageTitle; event('finish');
  }
  function draw() {
    var t = Math.max(0, ac.currentTime - t0), i = 0, ks = ui.track.children;
    while (i < phases.length && t >= phases[i].s) { t -= phases[i].s; ks[i].style.setProperty('--p', 1); i++; }
    if (i >= phases.length) { finish(false); return; }
    var p = phases[i], bar = ks[i], left = Math.ceil(p.s - t);
    bar.style.setProperty('--p', (t / p.s).toFixed(4));
    var name = WORDS[p.k] + (p.r ? ' · ' + p.r + '/' + v.rounds : '');
    if (i !== shown) {
      shown = i;
      var n = phases[i + 1];
      swap(ui.next, n ? fill(T.tm_next, { p: lower(WORDS[n.k]), t: mmss(n.s) }) : p.up ? fill(T.tm_cap, { t: mmss(p.s) }) : v.mode === 'amrap' ? T.tm_left : T.tm_last);
      st.classList.toggle('p-rest', p.k === 'rest'); st.classList.toggle('p-ready', p.k === 'ready'); st.classList.toggle('ends', !!p.up);
      lapsOn(v.mode === 'amrap' && p.k === 'work');
      ui.live.textContent = name;
    }
    var text = mmss(p.up ? Math.floor(t) : left);
    if (ui.clock.dataset.v !== text) { put(text); document.title = text + ' ' + WORDS[p.k] + ' | Fitmer'; }
    say(!p.up && left <= 3 ? [0, T.f_voice_c3, T.f_voice_c2, T.f_voice_c1][left] : name);
  }
  function tick() { if (state !== 'run') return; draw(); if (state === 'run') raf = requestAnimationFrame(tick); }
  // В фоновой вкладке кадров нет: заголовок и финиш обновляем по секундам.
  setInterval(function () { if (state === 'run' && document.hidden) draw(); }, 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && state === 'run') wake(true); });

  function event(name) {
    if (window.FITMER_HIT) window.FITMER_HIT(name + '-' + v.mode);
    if (window.gtag && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) window.gtag('event', 'timer_' + name, { timer_mode: v.mode, timer_page: document.body.dataset.ch });
  }

  ui.modes.addEventListener('pick', function (e) { pick(MODES[e.detail]); });
  ui.go.addEventListener('click', toggle);
  ui.fin.addEventListener('click', function () { if (state === 'run' || state === 'pause') finish(true); });
  ui.reset.addEventListener('click', function () { if (ac && state === 'pause') ac.resume(); prepare(); ui.go.focus({ preventScroll: true }); });
  ui.tap.addEventListener('click', function () {
    if (state !== 'run' || ac.currentTime - lapAt < 1) return; // двойное касание — один раунд
    lapAt = ac.currentTime; laps++; drawLaps();
  });
  ui.undo.addEventListener('click', function () { if (laps) { laps--; drawLaps(); } });
  ui.snd.addEventListener('click', function () {
    sound = !sound; if (gain) gain.gain.value = sound ? 1 : 0;
    ui.snd.setAttribute('aria-pressed', sound); $('span', ui.snd).textContent = sound ? T.tm_voice_on : T.tm_voice_off;
  });
  if (!document.fullscreenEnabled) ui.full.hidden = true; // на iPhone у страниц полного экрана нет
  ui.full.addEventListener('click', function () {
    if (document.fullscreenElement) document.exitFullscreen(); else st.requestFullscreen().catch(function () { ui.full.hidden = true; });
  });
  document.addEventListener('fullscreenchange', function () { $('span', ui.full).textContent = document.fullscreenElement ? T.tm_full_off : T.tm_full; });
  document.addEventListener('keydown', function (e) {
    if (e.code !== 'Space' || e.repeat || state === 'idle' || state === 'done' || /^(BUTTON|A|SUMMARY|INPUT)$/.test(e.target.tagName)) return;
    e.preventDefault(); toggle();
  });

  // «Поставить на таймер»: идущую тренировку без второго нажатия не сбрасываем.
  all('[data-run]').forEach(function (b) {
    var s = $('span', b), was = s.textContent, sure = 0;
    b.addEventListener('click', function () {
      if (st.classList.contains('live') && !sure) {
        s.textContent = T.tm_stop; sure = setTimeout(function () { sure = 0; s.textContent = was; }, 4000);
        return;
      }
      clearTimeout(sure); sure = 0; s.textContent = was;
      if (ac && state === 'pause') ac.resume();
      var a = b.dataset.run.split('|');
      v.mode = a[0]; if (a[0] === 'emom') v.rounds = +a[1]; else v.min = +a[1];
      set.rounds(v.rounds); set.min(v.min); wod = a[2];
      choose(ui.modes, MODES.indexOf(a[0])); prepare();
      st.scrollIntoView({ behavior: smooth() }); ui.go.focus({ preventScroll: true });
    });
  });

  // ---------- переходы внутри страницы ----------
  // #emom и другие режимы — ссылки меню на языках, где у режима нет своей страницы.
  var general = UI.open;
  function open(id, jump) {
    if (MODES.indexOf(id) >= 0) {
      if (state === 'idle' || state === 'done') pick(id);
      if (jump) st.scrollIntoView({ behavior: smooth() });
      return true;
    }
    return general(id, jump);
  }
  UI.open = open;
  addEventListener('popstate', function () { open(location.hash.slice(1), false); });
  prepare();
  open(location.hash.slice(1), false);

  // ---------- турнир: ближайший по датам, без турниров — ссылка на раздел ----------
  var now = new Date(), today = new Date(now - now.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  all('[data-cups]').forEach(function (box) {
    var next = all('[data-from]', box).filter(function (c) { return c.dataset.to >= today; }).sort(function (a, b) { return a.dataset.from < b.dataset.from ? -1 : 1; })[0];
    if (!next) return;
    var f = new Intl.DateTimeFormat(T.lang, { day: 'numeric', month: 'long', timeZone: 'UTC' }), a = new Date(next.dataset.from), b = new Date(next.dataset.to);
    $('[data-dates]', next).textContent = f.formatRange ? f.formatRange(a, b) : f.format(a) + ' – ' + f.format(b);
    var when = $('[data-when]', next); if (when) when.textContent = (next.dataset.from <= today ? T.t_now : T.t_soon) + ',';
    next.hidden = false; $('[data-none]', box).hidden = true;
  });

  // ---------- живое идёт, только пока видно; при «уменьшить движение» стоит ----------
  each('[data-la]', function (e) {
    var t = +e.dataset.la, whole = 240;
    return function () { t = t > 1 ? t - 1 : whole; $('b', e).textContent = mmss(t); e.style.setProperty('--p', ((whole - t + 10) / (whole + 10) * 100).toFixed(1) + '%'); };
  });
  each('[data-utc]', function (e) {
    var p = e.textContent.split(':').map(Number), t = p[0] * 3600 + p[1] * 60 + p[2];
    return function () { t++; e.textContent = two(Math.floor(t / 3600)) + ':' + two(Math.floor(t / 60) % 60) + ':' + two(t % 60); };
  });
})();
