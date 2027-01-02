// Таймер страниц режимов (/tabata-timer/ и другие), без библиотек. Спека — docs/infrastructure/site.md,
// «Страницы режимов». Часы — AudioContext: все сигналы ставятся в очередь на старте, поэтому голос не отстаёт
// от цифр, даже когда браузер притормаживает фоновую вкладку. Строки — window.FITMER_TIMER (build_timers.py).
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var each = function (sel, fn) { [].forEach.call(document.querySelectorAll(sel), fn); };
  var UI = window.FITMER_UI, swap = UI.swap, S = window.FITMER_TIMER, W = S.wod || {}, box = $('timer'), READY = 10;
  var CUES = ['get_ready', 'work', 'rest', 'halfway', '3', '2', '1', 'done'];
  var pageTitle = document.title;
  var mode = box.dataset.mode, params = {};


  var ac = null, gain = null, buffers = {}, queued = [], sound = true;
  var segs = [], total = 0, t0 = 0, state = 'idle', shown = -1, raf = 0, lock = null, laps = [], skipped = false;

  var mmss = UI.mmss;
  var rules = new Intl.PluralRules(S.lang);
  function plural(forms, n) { return n + ' ' + (forms[rules.select(n)] || forms.other); }
  function fill(s, v) { return s.replace(/\{(\w+)\}/g, function (_, k) { return v[k]; }); }

  // ---------- режимы: каждый — список фаз [вид, секунды, раунд, название] ----------
  // S.wod есть только на страницах комплексов (build_wods.py): stations — названия станций, ladder — «Death by…».
  var MODES = {
    tabata: function (p) {
      var out = [];
      for (var i = 1; i <= p.rounds; i++) out.push(['work', p.work, i], ['rest', p.rest, i]);
      return out;
    },
    emom: function (p) {
      var out = [];
      for (var i = 1; i <= p.rounds; i++) out.push(['work', p.every, i]);
      return out;
    },
    amrap: function (p) { return [['work', p.min * 60, 0]]; },
    fortime: function (p) { return [['work', p.min * 60, 0]]; },
    stations: function (p) {
      var out = [];
      for (var i = 1; i <= p.rounds; i++) {
        W.stations.forEach(function (name) { out.push(['work', 60, i, name]); });
        if (i < p.rounds) out.push(['rest', 60, i]);
      }
      return out;
    }
  };

  function build() {
    segs = []; total = 0;
    [['ready', READY, 0]].concat(MODES[mode](params[mode])).forEach(function (s) {
      segs.push({ kind: s[0], at: total, len: s[1], round: s[2], name: s[3] || (W.ladder && s[0] === 'work' ? plural(W.ladder, s[2]) : '') }); total += s[1];
    });
    UI.bars($('track'), segs.map(function (s) { return [{ ready: 'g', work: 'w', rest: 'r' }[s.kind], Math.max(s.len, s.kind === 'ready' ? total * .012 : 0) / total * 100]; }));
  }

  function digits(text) { UI.clock($('digits'), text); }
  function lapsText() { return laps.length ? plural(S.rounds, laps.length) : ''; }
  function label(text, pause) {
    var lb = $('go').querySelector('.lb'), s = swap(lb, text);
    $('go').classList.toggle('pause', !!pause);
    if (s) lb.style.setProperty('--lw', s.offsetWidth + 1 + 'px');
  }
  function phase(kind) { ['ready', 'rest', 'done'].forEach(function (k) { box.classList.toggle('p-' + k, k === kind); }); }

  function drawSetup() {
    build();
    var p = params[mode], len = total - READY;
    box.dataset.mode = mode;
    each('[data-show]', function (el) { var off = el.dataset.show !== mode; el.classList.toggle('off', off); el.inert = off; });
    swap($('phase'), S.modes[mode]);
    swap($('round'), mode === 'fortime' ? S.cap + ' ' + mmss(len) : p.rounds ? plural(mode === 'emom' ? S.intervals : S.rounds, p.rounds) : '');
    digits(mode === 'fortime' ? '0:00' : mmss(len));
    label(S.start);
  }

  // ---------- звук ----------
  function load() {
    var urls = CUES.map(function (c) { return [c, box.dataset.voice + c + '.mp3']; });
    urls.push(['gong', box.dataset.gong]);
    return Promise.all(urls.map(function (u) {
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
  function hush() {
    queued.forEach(function (s) { try { s.stop(); } catch (e) {} });
    queued = [];
  }
  function fanfare(at) { cue('gong', at); cue('done', at + .9); }
  function schedule() {
    hush();
    segs.forEach(function (s) {
      cue(s.kind === 'ready' ? 'get_ready' : s.kind, t0 + s.at);
      if (mode === 'amrap' && s.kind === 'work' && s.len >= 120) cue('halfway', t0 + s.at + s.len / 2);
      if (s.len >= 5) [3, 2, 1].forEach(function (n) { cue('' + n, t0 + s.at + s.len - n); });
    });
    fanfare(t0 + total);
  }

  // ---------- ход ----------
  function wake(on) {
    if (on && navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) {
      if (state === 'run') lock = l; else l.release();
    }, function () {});
    if (!on && lock) { lock.release(); lock = null; }
  }
  function active() { return state === 'run' || state === 'pause'; }
  function working() { return active() && segs[shown] && segs[shown].kind === 'work'; }
  function elapsed() { return Math.min(total - READY, Math.max(0, Math.floor(ac.currentTime - t0 - READY))); }

  // AMRAP: касание считает раунд, рядом «Финиш». For Time и «Death by…»: «Финиш». Остальным хватает паузы.
  function buttons() {
    var tap = working() && mode === 'amrap', ends = tap || working() && (mode === 'fortime' || !!W.ladder);
    box.classList.toggle('idle', !active() && state !== 'done');
    box.classList.toggle('live', active() || state === 'done');
    box.classList.toggle('ends', ends);
    box.classList.toggle('tap', tap && state === 'run');
    box.classList.toggle('paused', state === 'pause');
    $('go').parentNode.classList.toggle('on', active());
    label(state === 'pause' ? S.resume : state === 'run' ? S.pause : state === 'done' ? S.again : S.start, state === 'run');
    $('lap').parentNode.classList.toggle('on', tap); $('lap').parentNode.inert = !tap;
    $('lap').disabled = state === 'pause';
    $('lap').querySelector('b').textContent = laps.length;
    $('undo').disabled = !laps.length;
    $('skip').classList.toggle('off', !active() || ends);
    var fin = box.querySelector('.fin'); fin.classList.toggle('on', state === 'done'); fin.inert = state !== 'done';
  }

  function start(byKeyboard) {
    if (state !== 'idle') return;
    state = 'loading';
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      gain = ac.createGain(); gain.gain.value = sound ? 1 : 0; gain.connect(ac.destination);
      // Звонок или блокировка экрана на iPhone глушат контекст: честно показываем паузу.
      ac.onstatechange = function () { if (state === 'run' && ac.state !== 'running') setPaused(true); };
    }
    // Голос ждём не дольше 1,5 с: на плохой сети важнее начать, опоздавший голос подключится на ходу.
    var voice = load(), late = false;
    voice.then(function () { if (late && active()) schedule(); });
    Promise.all([ac.resume(), Promise.race([voice, new Promise(function (r) { setTimeout(r, 1500); })])]).then(function () {
      late = true; state = 'run'; shown = -1; laps = []; skipped = false; t0 = ac.currentTime + .05;
      $('splits').textContent = '';
      schedule(); wake(true); draw();
      if (byKeyboard) $('go').focus({ preventScroll: true });
      raf = requestAnimationFrame(tick);
      event('start');
    }).catch(function () { state = 'idle'; });
  }
  function setPaused(on) {
    state = on ? 'pause' : 'run';
    buttons(); wake(!on);
  }
  function togglePause() {
    if (state === 'run') { setPaused(true); ac.suspend(); }
    else if (state === 'pause') ac.resume().then(function () { if (state === 'pause') { setPaused(false); tick(); } });
  }
  function skip() {
    var s = segs[shown]; if (!active() || !s) return;
    if (s.kind !== 'ready') skipped = true;
    t0 = ac.currentTime - (s.at + s.len);
    schedule(); draw();
  }
  function drawLaps() {
    swap($('round'), lapsText());
    $('track').children[shown].innerHTML = laps.map(function (t) { return '<b style="left:' + t / segs[shown].len * 100 + '%"></b>'; }).join('');
    buttons();
  }
  function lap() {
    if (state !== 'run' || mode !== 'amrap' || !working()) return;
    var t = ac.currentTime - t0 - READY;
    if (t - (laps[laps.length - 1] || 0) < 1) return; // двойное касание — один раунд
    laps.push(t); drawLaps();
    $('live').textContent = lapsText();
  }
  function reset() {
    cancelAnimationFrame(raf); hush();
    state = 'idle'; wake(false); laps = []; shown = -1;
    phase(''); swap($('next'), ''); $('live').textContent = $('splits').textContent = '';
    document.title = pageTitle; buttons(); drawSetup();
  }
  function finish(early) {
    var time = mmss(elapsed()), p = params[mode], sum = '', splits = '', full = 0;
    if (W.ladder) {
      full = early ? segs[shown].round - 1 : p.rounds;
      if (!skipped) sum = fill(W.sum, { rounds: plural(W.minutes, full), reps: plural(W.ladder, full * (full + 1) / 2) });
    } else if (mode === 'fortime') sum = fill(early ? S.sum_fortime : S.sum_cap, { time: time });
    else if (mode === 'amrap') {
      if (laps.length) sum = fill(S.sum_rounds, { rounds: lapsText(), time: time });
      if (laps.length > 1) splits = S.splits + ' ' + laps.map(function (t, i) { return mmss(Math.round(t - (i ? laps[i - 1] : 0))); }).join(', ');
    } else if (!skipped) {
      sum = mode === 'emom' ? fill(S.sum_emom, { intervals: plural(S.intervals, p.rounds), every: mmss(p.every) })
        : fill(S.sum_rounds, { rounds: plural(S.rounds, p.rounds), time: time });
    }
    state = 'done'; wake(false); cancelAnimationFrame(raf);
    if (!early) [].forEach.call($('track').children, function (el) { el.style.setProperty('--p', 1); });
    if (early) { hush(); ac.resume(); fanfare(ac.currentTime + .05); }
    phase('done');
    swap($('phase'), S.done); $('live').textContent = S.done + '. ' + sum;
    swap($('round'), mode === 'amrap' && laps.length ? time : '');
    digits(W.ladder ? '' + full : mode === 'amrap' && laps.length ? '' + laps.length : time);
    swap($('next'), sum); $('splits').textContent = splits;
    document.title = pageTitle; buttons();
    event('finish');
  }

  // Строка над кнопками: у станций и «Death by…» — что дальше, у остальных комплексов — движения раунда.
  function drawNext(i) {
    var n = segs[i + 1];
    swap($('next'), W.next ? (n ? fill(W.next, { name: n.name || S.phases[n.kind] }) : '') : W.line ? W.line
      : mode === 'amrap' ? S.tap : matchMedia('(hover: hover)').matches ? S.hint : '');
  }

  function draw() {
    var t = Math.max(0, ac.currentTime - t0);
    if (t >= total) { finish(false); return; }
    var i = 0;
    while (i < segs.length - 1 && t >= segs[i + 1].at) i++;
    var s = segs[i], up = mode === 'fortime' && s.kind === 'work';
    var text = mmss(up ? Math.floor(t - s.at) : Math.ceil(s.at + s.len - t));
    var name = s.name || (s.kind === 'work' && mode !== 'tabata' ? S.modes[mode] : S.phases[s.kind]);
    if (i !== shown) {
      shown = i;
      phase(s.kind);
      swap($('phase'), name); $('live').textContent = name;
      swap($('round'), s.round ? s.round + ' / ' + params[mode].rounds : up ? S.cap + ' ' + mmss(s.len) : '');
      [].forEach.call($('track').children, function (el, n) { if (n < segs.length) el.style.setProperty('--p', n < i ? 1 : 0); });
      drawNext(i);
      buttons();
    }
    var bar = $('track').children[i];
    bar.style.setProperty('--p', (t - s.at) / s.len);
    if ($('digits').dataset.v !== text) {
      digits(text);
      document.title = text + ' ' + name + ' | Fitmer';
    }
  }
  function tick() { if (state !== 'run') return; draw(); raf = requestAnimationFrame(tick); }
  // В фоновой вкладке кадров нет: заголовок и финиш обновляем по секундам.
  setInterval(function () { if (state === 'run' && document.hidden) draw(); }, 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && state === 'run') wake(true); });

  // ---------- управление ----------
  each('[data-show]', function (el) {
    var m = el.dataset.show, s = el.firstElementChild, k = s.dataset.k;
    params[m] = params[m] || {};
    params[m][k] = +s.dataset.v;
    UI.stepper(s, function (n) { params[m][k] = n; drawSetup(); });
  });
  // Режимы — страницы со своим текстом, но переключаются на месте: таймер меняется сразу, заголовок и статья приходят следом.
  var tabs = [].slice.call(box.querySelectorAll('nav.seg a')), pages = {}, wanted = location.pathname;
  function tabOf(path) { return tabs.filter(function (a) { return a.pathname === path; })[0]; }
  function page(path) {
    return pages[path] = pages[path] || fetch(path).then(function (r) { if (!r.ok) throw r.status; return r.text(); })
      .then(function (t) { return new DOMParser().parseFromString(t, 'text/html'); }).catch(function (e) { delete pages[path]; throw e; });
  }
  function copy(sel, doc, attr) {
    var from = doc.querySelectorAll(sel);
    each(sel, function (el, i) { if (!from[i]) return; if (attr) el.setAttribute(attr, from[i].getAttribute(attr)); else el.innerHTML = from[i].innerHTML; });
  }
  function show(doc) {
    pageTitle = doc.title; if (!active()) document.title = pageTitle;
    copy('.tmr h1, .tmr .sub, .langs, .sheet .lg, #app', doc);
    copy('link[rel=canonical]', doc, 'href'); copy('meta[name=description]', doc, 'content'); copy('a[data-store]', doc, 'href');
    while (box.nextElementSibling) box.nextElementSibling.remove();
    var next = doc.getElementById('timer');
    while ((next = next.nextElementSibling)) box.parentNode.appendChild(document.importNode(next, true));
    own = doc.body.dataset.ch; document.body.dataset.ch = own; channel();
    if (!UI.calm.matches) each('.tmr h1, .tmr .sub', function (el) { el.animate([{ opacity: 0 }, { opacity: 1 }], 220); });
  }
  function go(a) {
    var path = a.pathname;
    if (path === wanted) return;
    wanted = path;
    if (state !== 'idle') { if (ac && state === 'pause') ac.resume(); reset(); }
    tabs.forEach(function (t) { if (t === a) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); });
    UI.slide(a.parentNode); mode = a.dataset.mode; drawSetup();
    page(path).then(function (doc) { if (wanted === path) { show(doc); hit('view'); } }, function () { if (wanted === path) location.replace(path); });
  }
  if (tabs.length) {
    document.addEventListener('click', function (e) {
      var link = e.target.closest && e.target.closest('a[href]'), a = link && link.origin === location.origin && !link.hash && !link.hreflang && tabOf(link.pathname);
      if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault(); e.stopPropagation(); UI.shut();
      if (link.dataset.gc) hit(link.dataset.gc);
      if (link !== a) scrollTo({ top: 0, behavior: UI.smooth() });
      if (a.pathname !== wanted) { history.pushState(null, '', a.pathname); go(a); }
    }, true);
    addEventListener('popstate', function () { var a = tabOf(location.pathname); if (a) go(a); });
    // Соседние страницы берём заранее, когда браузер свободен: тогда текст меняется вместе с таймером.
    if (!(navigator.connection && navigator.connection.saveData)) addEventListener('load', function () {
      setTimeout(function () { tabs.forEach(function (a) { page(a.pathname).catch(function () {}); }); }, 1200);
    });
  }
  $('go').addEventListener('click', function (e) { if (state === 'idle') start(!e.detail); else if (state === 'done') reset(); else togglePause(); });
  $('finish').addEventListener('click', function () { if (working()) finish(true); });
  $('lap').addEventListener('click', lap);
  $('digits').addEventListener('click', lap);
  $('skip').addEventListener('click', skip);
  $('undo').addEventListener('click', function () { laps.pop(); drawLaps(); });
  $('reset').addEventListener('click', reset);
  $('sound').addEventListener('click', function () {
    sound = !sound; if (gain) gain.gain.value = sound ? 1 : 0;
    this.setAttribute('aria-pressed', sound); this.querySelector('span').textContent = sound ? S.sound_on : S.sound_off;
  });
  // На iPhone полноэкранного режима у страниц нет: растягиваем карточку стилями.
  function fullLabel() { $('full').querySelector('span').textContent = document.fullscreenElement || box.classList.contains('full') ? S.full_off : S.full_on; }
  var backTo = 0;
  function stretch() {
    var on = !box.classList.contains('full');
    if (on) backTo = scrollY; // без карточки страница короче, и прокрутка сбивается
    box.classList.toggle('full', on); document.documentElement.classList.toggle('locked', on);
    if (!on) scrollTo({ top: backTo, behavior: 'instant' });
    fullLabel();
  }
  $('full').addEventListener('click', function () {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (box.requestFullscreen && !box.classList.contains('full')) box.requestFullscreen().catch(stretch);
    else stretch();
  });
  document.addEventListener('fullscreenchange', fullLabel);
  // После клика мышью фокус с кнопки снимаем, иначе пробел нажмёт её ещё раз вместо паузы.
  box.addEventListener('click', function (e) { if (e.detail && document.activeElement && document.activeElement.tagName !== 'INPUT' && box.contains(document.activeElement)) document.activeElement.blur(); });
  document.addEventListener('keydown', function (e) {
    if (e.code !== 'Space' || e.repeat || /^(BUTTON|A|SUMMARY|INPUT)$/.test(e.target.tagName)) return;
    e.preventDefault();
    if (state === 'idle') start(true); else togglePause();
  });

  // ---------- аналитика: GoatCounter и GA4 (ga.js), как на лендинге; с localhost ничего не уходит ----------
  var GC = 'https://fitmer.goatcounter.com/count';
  var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  var own = document.body.dataset.ch, ch = own, urlCh = '';
  try { urlCh = (new URLSearchParams(location.search).get('ch') || '').toLowerCase(); } catch (e) {}
  // Метка из ссылки (?ch=) важнее своей.
  function channel() {
    ch = own;
    if (!/^[a-z0-9_-]{1,40}$/.test(urlCh)) return;
    ch = urlCh;
    each('a[data-store]', function (a) {
      a.href = a.getAttribute('href').replace('ct=' + own, 'ct=' + ch).replace('utm_source%3D' + own + '%26', 'utm_source%3D' + ch + '%26');
    });
  }
  // Переход в стор — после ответа счётчика, но не дольше 800 мс (install-attribution.md, «Как уходит клик»).
  function hit(name, done) {
    var fired = false;
    function fin() { if (!fired) { fired = true; if (done) done(); } }
    if (local || !window.fetch) { fin(); return; }
    fetch(GC + '?p=' + encodeURIComponent('/' + ch + '/' + name) + '&r=' + encodeURIComponent(document.referrer.indexOf(location.origin + '/') ? document.referrer.split(/[?#]/)[0] : '') + '&rnd=' + Math.random().toString(36).slice(2),
      { mode: 'no-cors', keepalive: true, credentials: 'omit' }).then(fin, fin);
    setTimeout(fin, 800);
  }
  function ga(name, data) { if (!local && window.gtag) window.gtag('event', name, data); }
  channel();
  function event(name) { hit(name + '-' + mode); ga('timer_' + name, { timer_mode: mode, timer_page: document.body.dataset.ch }); }
  hit('view');
  // Один обработчик на документ: статья под таймером меняется вместе с режимом.
  document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[data-gc]');
      if (!a || e.defaultPrevented) return;
      var href = a.href;
      if (a.dataset.store) ga('store_click', { store: a.dataset.store, timer_page: document.body.dataset.ch });
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank') { hit(a.dataset.gc); return; }
      e.preventDefault();
      hit(a.dataset.gc, function () { location.href = href; });
  });

  // Телефон: липкая кнопка стора, пока на экране нет ни таймера, ни кнопок сторов.
  var ua = navigator.userAgent || '', android = /android/i.test(ua);
  var ios = !android && (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  if ((ios || android) && 'IntersectionObserver' in window) {
    var bar = $(android ? 'mbar-android' : 'mbar-ios'), visible = new Set();
    var io = new IntersectionObserver(function (list) {
      list.forEach(function (e) { if (e.isIntersecting) visible.add(e.target); else visible.delete(e.target); });
      bar.hidden = visible.size > 0;
    });
    io.observe(box); io.observe($('app'));
  }

  drawSetup();
})();
