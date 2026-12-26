// Лендинг и /compete: канал из адреса, клики в GoatCounter, липкая кнопка стора на телефоне.
(function () {
  var T = window.FITMER_T || {};
  var lang = document.body.getAttribute('data-lang') || 'en';
  var ch = document.body.getAttribute('data-ch') || 'site';
  var GC = 'https://fitmer.goatcounter.com/count';

  // Канал из адреса (?ch=youtube) перебивает зашитый при сборке: счётчик, ct= App Store,
  // utm_source Play и переключатель языка. Без параметра всё как было (site / site-ru).
  var urlCh = '';
  try { urlCh = (new URLSearchParams(location.search).get('ch') || '').toLowerCase(); } catch (e) {}
  if (/^[a-z0-9_-]{1,32}$/.test(urlCh)) {
    ch = urlCh;
    var playRef = encodeURIComponent('utm_source=' + ch + '&utm_medium=web&utm_campaign=landing');
    var fixStore = function (u) {
      if (!u) return u;
      if (u.indexOf('apps.apple.com') >= 0) return u.replace(/([?&]ct=)[^&]*/, '$1' + encodeURIComponent(ch));
      if (u.indexOf('play.google.com') >= 0) return u.replace(/([?&]referrer=)[^&]*/, '$1' + playRef);
      return u;
    };
    document.querySelectorAll('a[href*="apps.apple.com"], a[href*="play.google.com"]').forEach(function (a) {
      a.setAttribute('href', fixStore(a.getAttribute('href')));
    });
    var bar = document.getElementById('mbar');
    if (bar) ['data-ios', 'data-android'].forEach(function (k) { bar.setAttribute(k, fixStore(bar.getAttribute(k))); });
    document.querySelectorAll('a[hreflang]').forEach(function (a) {
      var h = a.getAttribute('href');
      if (h && h.charAt(0) === '/') a.setAttribute('href', h.split('?')[0] + '?ch=' + encodeURIComponent(ch));
    });
  }


  // ---- запись в GoatCounter ----
  // fetch с keepalive переживает уход со страницы, и по нему видно, что запись дошла.
  // Встроенный браузер Instagram на iOS гасит страницу при переходе в App Store, и
  // sendBeacon за 250 мс до перехода часто не успевал: показов в сторе было в 1,5–1,8 раза
  // больше, чем кликов. Поэтому в стор уводим после ответа (но не дольше 800 мс).
  function hit(path, done) {
    var fired = false;
    function fin() { if (!fired) { fired = true; if (done) done(); } }
    var url = GC + '?p=' + encodeURIComponent(path) + '&rnd=' + Math.random().toString(36).slice(2);
    try {
      if (window.fetch) fetch(url, { mode: 'no-cors', keepalive: true, credentials: 'omit' }).then(fin, fin);
      else { var i = new Image(); i.onload = i.onerror = fin; i.src = url; window.__gc = i; }
    } catch (e) { fin(); }
    setTimeout(fin, 800);
  }
  // Клик по ссылке: записать и перейти после ответа. Клик с модификатором, в новой вкладке
  // или по пустой ссылке не трогаем: только записываем.
  function track(a, path) {
    if (!a) return;
    a.addEventListener('click', function (e) {
      var p = typeof path === 'function' ? path() : path;
      var href = a.getAttribute('href');
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey ||
          a.target === '_blank' || !href || href.charAt(0) === '#') { hit(p); return; }
      e.preventDefault();
      hit(p, function () { location.href = href; });
    });
  }
  function beacon(path) { hit('/' + ch + '/' + path); }
  beacon('view');
  document.querySelectorAll('[data-gc]').forEach(function (a) {
    track(a, function () { return '/' + ch + '/' + a.getAttribute('data-gc'); });
  });

  // Телефон: липкая кнопка стора под платформу, пока кнопки hero и финала не на экране.
  var mbar = document.getElementById('mbar');
  var ua = navigator.userAgent || '';
  var isAndroid = /android/i.test(ua);
  var isIOS = !isAndroid && (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  if (mbar && (isIOS || isAndroid) && 'IntersectionObserver' in window) {
    if (isAndroid) { mbar.href = mbar.getAttribute('data-android'); document.getElementById('mbar-t').textContent = T.mbar_android; }
    var visible = new Set();
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.isIntersecting ? visible.add(e.target) : visible.delete(e.target); });
      mbar.hidden = visible.size > 0;
    });
    document.querySelectorAll('.stores').forEach(function (s) { io.observe(s); });
  }

  fan();

  // ---- живой веер в hero ----
  // Телефоны по кругу меняются местами вместо навигации: ран → результат → настройка →
  // камера соревнований → снова ран. Уходящий из центра отъезжает влево, левый уходит
  // за спину, из-за спины выезжает правый. Экраны — настоящие кадры приложения
  // (tools/web-site/fan_shots.sh), разворот плашек — кадры их анимации; палец, кольцо
  // вокруг паузы и прокрутку рисуем сами. Без JS и при «уменьшить движение» остаётся
  // статичный веер из трёх.
  function fan() {
    var box = document.querySelector('.fan');
    if (!box || !window.matchMedia || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var dir = box.getAttribute('data-fan');
    var el = {
      setup: box.querySelector('.p-left'), run: box.querySelector('.p-mid'),
      results: box.querySelector('.p-right'), comp: box.querySelector('.p-back')
    };
    if (!dir || !el.setup || !el.run || !el.results || !el.comp) return;

    // Кадр 390×844 растянут в 280×608 по высоте (object-fit: cover, по центру).
    // Точки — из build/fan-shots/<lang>/fan.json харнесса, в логических px телефона.
    var S = 608 / 844, OX = (280 - 390 * S) / 2;
    function pt(x, y) { return [x * S + OX, y * S]; }
    var P = {
      roundsAdd: pt(324, 368.5), sound: pt(330, 550), prep: pt(195, 677.5), sheetDone: pt(195, 746),
      comp: pt(330, 632), openCamera: pt(245, 752),
      chip: pt(250.8, 97), pill: pt(195, 607), sheetHeader: pt(195, 319.6), share: pt(268.2, 760),
      compClose: pt(341, 147), compStart: pt(195, 450)
    };
    var RES_SCROLL = 311 * S; // results-extent
    var SETUP_SCROLL = 0;      // setup-scroll: читаем по высоте длинного кадра

    var src = {};
    function add(name, n, from) { for (var i = from || 0; i <= n; i++) src[name + '-' + i] = dir + name + '-' + i + '.webp'; }
    add('setup', 8); add('run', 13);
    add('hr-in', 17, 1); add('hr-out', 17, 1); add('plan-in', 17, 1); add('plan-out', 17, 1);
    add('comp-count', 3, 1); add('comp-run', 5);
    ['setup-tall', 'setup-bar', 'results', 'results-bar', 'stamp', 'comp-ready', 'comp-intro']
      .forEach(function (n) { src[n] = dir + n + '.webp'; });

    // Кольцо вокруг паузы: в кадрах оно стёрто, рисуем своё — плавно.
    var R = { cx: 195.14 * S + OX, cy: 716 * S, r: (120 - 3.6) / 2 * S, w: 3.6 * S };
    function ringSvg() {
      var c = 2 * Math.PI * R.r;
      return '<svg class="ring" width="280" height="608" viewBox="0 0 280 608">' +
        '<circle class="track" cx="' + R.cx + '" cy="' + R.cy + '" r="' + R.r + '" stroke-width="' + R.w + '"/>' +
        '<circle class="arc" cx="' + R.cx + '" cy="' + R.cy + '" r="' + R.r + '" stroke-width="' + R.w + '"' +
        ' stroke-dasharray="0 ' + c + '" transform="rotate(-90 ' + R.cx + ' ' + R.cy + ')"/></svg>';
    }
    function scrollHtml(cls, img, extra, bar) {
      return '<div class="res ' + cls + '"><div class="res-scroll"><img alt="" src="' + src[img] + '">' +
        (extra || '') + '</div><img class="res-bar" alt="" src="' + src[bar] + '"></div>';
    }

    function layer(phone, html) {
      var s = document.createElement('div');
      s.className = 'fan-scr';
      s.innerHTML = '<img class="fx" alt="">' + (html || '') + '<span class="finger"></span>';
      phone.appendChild(s);
      return {
        base: phone.querySelector('img'), fx: s.querySelector('.fx'), finger: s.querySelector('.finger'),
        q: function (sel) { return s.querySelector(sel); }
      };
    }
    var L = {
      setup: layer(el.setup, scrollHtml('setup', 'setup-tall', '', 'setup-bar')),
      run: layer(el.run, ringSvg()),
      results: layer(el.results,
        scrollHtml('results', 'results', '<img class="stamp" alt="" src="' + src.stamp + '">', 'results-bar')),
      comp: layer(el.comp)
    };

    var timers = [];
    function at(ms, fn) { timers.push(setTimeout(fn, ms)); }

    // Кадр: мгновенно (тик, нажатие, кадр анимации) или плавно (смена экрана).
    // Новый кадр отменяет недоигранную смену: иначе она дописала бы старый поверх.
    function frame(k, name, fade) {
      var l = L[k];
      var v = l.v = (l.v || 0) + 1;
      l.fx.style.transition = 'none'; l.fx.style.opacity = '0';
      if (!fade) { l.base.src = src[name]; return; }
      l.fx.src = src[name];
      void l.fx.offsetWidth;
      l.fx.style.transition = 'opacity .28s ease'; l.fx.style.opacity = '1';
      at(300, function () {
        if (l.v !== v) return;
        l.base.src = src[name]; l.fx.style.transition = 'none'; l.fx.style.opacity = '0';
      });
    }
    // Анимация из приложения: кадры по 20 мс, как сняты. Все кадры заранее лежат в
    // слое готовыми (смена src каждые 20 мс дёргается на декодировании): показываем
    // нужный по requestAnimationFrame, в конце отдаём последний основному кадру.
    var stacks = {};
    function stack(k, name, n) {
      var box = document.createElement('div');
      box.className = 'anim';
      for (var i = 1; i <= n; i++) {
        var im = document.createElement('img');
        im.alt = ''; im.decoding = 'sync'; im.src = src[name + '-' + i];
        box.appendChild(im);
      }
      L[k].fx.after(box); // под кольцом и пальцем
      stacks[name] = box.children;
    }
    function anim(k, name, n, t) {
      at(t, function () {
        var imgs = stacks[name], start = performance.now(), shown = -1, v = L[k].v = (L[k].v || 0) + 1;
        (function step(now) {
          if (L[k].v !== v) { if (shown >= 0) imgs[shown].classList.remove('on'); return; }
          var i = Math.min(n - 1, Math.floor(((now || performance.now()) - start) / 20));
          if (i !== shown) { if (shown >= 0) imgs[shown].classList.remove('on'); imgs[i].classList.add('on'); shown = i; }
          if (i < n - 1) { raf.push(requestAnimationFrame(step)); return; }
          // Последний кадр — основным, слой анимации гасим кадром позже, без мигания.
          L[k].base.src = src[name + '-' + n];
          raf.push(requestAnimationFrame(function () { imgs[shown].classList.remove('on'); }));
        })();
      });
    }
    var raf = [];
    stack('run', 'hr-in', 17); stack('run', 'hr-out', 17);
    stack('run', 'plan-in', 17); stack('run', 'plan-out', 17);

    // Палец: опустить, вести (той же кривой и временем, что и прокрутку), поднять.
    var EASE = 'cubic-bezier(.45,0,.25,1)';
    function down(k, p) {
      var f = L[k].finger;
      f.style.transition = 'none';
      f.style.transform = 'translate(' + p[0] + 'px,' + p[1] + 'px)';
      f.classList.remove('up'); void f.offsetWidth; f.classList.add('on');
    }
    function move(k, p, ms) {
      var f = L[k].finger;
      f.style.transition = 'transform ' + ms + 'ms ' + EASE;
      f.style.transform = 'translate(' + p[0] + 'px,' + p[1] + 'px)';
    }
    function up(k) { var f = L[k].finger; f.classList.remove('on'); f.classList.add('up'); }
    function tap(k, p, t, pressed, after, fade) {
      at(t, function () { down(k, p); if (pressed) frame(k, pressed); });
      at(t + 260, function () { up(k); if (after) frame(k, after, fade); });
    }
    function scroll(k, y, ms) {
      var s = L[k].q('.res-scroll');
      s.style.transition = ms ? 'transform ' + ms + 'ms ' + EASE : 'none';
      s.style.transform = 'translateY(' + (-y) + 'px)';
    }
    // Свайп вверх: палец и содержимое едут вместе, одной кривой.
    function swipe(k, from, dy, t, ms) {
      var to = [from[0], from[1] - dy];
      at(t, function () { down(k, from); });
      at(t + 150, function () { move(k, to, ms); scroll(k, dy, ms); });
      at(t + 150 + ms, function () { up(k); });
      return to;
    }
    function stamp(state) {
      var st = L.results.q('.stamp');
      st.classList.remove('hide', 'slam');
      if (state) { void st.offsetWidth; st.classList.add(state); }
    }

    // ---- кольцо рана: прогресс фазы от времени сцены ----
    // Сцена начинается на 0:05 работы (20 с) и в 5 с переходит в отдых (10 с).
    var arc = L.run.q('.arc'), ringSince = 0, ringRaf = 0, ringT = 0, ringWork = null;
    var CIRC = 2 * Math.PI * R.r;
    function ringAt(t) {
      var work = t < 5;
      var p = work ? (15 + t) / 20 : Math.min(1, (t - 5) / 10);
      arc.setAttribute('stroke-dasharray', (p * CIRC) + ' ' + CIRC);
      if (work !== ringWork) { ringWork = work; L.run.q('.ring').setAttribute('class', 'ring ' + (work ? 'work' : 'rest')); }
    }
    function ringGo() {
      ringSince = performance.now() - ringT * 1000;
      cancelAnimationFrame(ringRaf);
      (function loop(now) {
        ringT = Math.max(0, ((now || performance.now()) - ringSince) / 1000);
        ringAt(ringT);
        ringRaf = requestAnimationFrame(loop);
      })();
    }
    function ringStop() { cancelAnimationFrame(ringRaf); }

    // Начало сцены: ставим, пока телефон за спиной, чтобы его не было видно.
    var reset = {
      run: function () { frame('run', 'run-0'); ringStop(); ringT = 0; ringAt(0); },
      results: function () { L.results.q('.res').classList.add('on'); scroll('results', 0); stamp('hide'); },
      setup: function () { frame('setup', 'setup-0'); L.setup.q('.res').classList.remove('on', 'out'); scroll('setup', 0); },
      comp: function () { frame('comp', 'comp-ready'); }
    };
    var scene = {
      // Секунда — кадр: 0:05…0:01 работы, отдых. ♥ разворачивает карточку пульса,
      // «Далее» — план; тапы в середине секунды, анимация успевает до тика.
      run: function () {
        ringT = 0; ringGo();
        var sec = { 1: 'run-1', 2: 'run-2', 3: 'run-3', 4: 'run-4', 5: 'run-5', 6: 'run-7', 7: 'run-8',
          8: 'run-9', 9: 'run-11', 10: 'run-12', 11: 'run-13' };
        Object.keys(sec).forEach(function (s) { at(s * 1000, function () { frame('run', sec[s]); }); });
        tap('run', P.chip, 5250, 'run-6'); anim('run', 'hr-in', 17, 5510);
        tap('run', P.chip, 7300); anim('run', 'hr-out', 17, 7560);
        tap('run', P.pill, 8250, 'run-10'); anim('run', 'plan-in', 17, 8510);
        tap('run', P.sheetHeader, 10300); anim('run', 'plan-out', 17, 10560);
        at(11700, ringStop);
        return 11700;
      },
      // Штамп падает, палец листает до пульса и обратно, тап «Поделиться».
      results: function () {
        at(500, function () { stamp('slam'); });
        var to = swipe('results', [150, 470], RES_SCROLL, 2000, 1500);
        at(5100, function () { down('results', to); });
        at(5250, function () { move('results', [150, 470], 1100); scroll('results', 0, 1100); });
        at(6350, function () { up('results'); });
        tap('results', P.share, 7100);
        return 7800;
      },
      // +1 раунд, звук выкл/вкл, «Подготовка», свайп к «Режиму соревнований», вкл,
      // «Открыть камеру».
      setup: function () {
        tap('setup', P.roundsAdd, 700, 'setup-1', 'setup-2');
        tap('setup', P.sound, 1800, null, 'setup-3');
        tap('setup', P.sound, 2600, null, 'setup-2');
        tap('setup', P.prep, 3500, 'setup-4', 'setup-5', true);
        tap('setup', P.sheetDone, 5100, null, 'setup-2', true);
        // Длинный кадр поверх: прокрутка плавная, потом снова обычные кадры.
        at(5950, function () { L.setup.q('.res').classList.add('on'); });
        swipe('setup', [150, 520], SETUP_SCROLL, 6000, 900);
        // В обычном кадре после прокрутки шапка с кнопками закреплена — проявляем её плавно.
        at(7100, function () { frame('setup', 'setup-6'); L.setup.q('.res').classList.add('out'); });
        at(7400, function () { L.setup.q('.res').classList.remove('on', 'out'); });
        tap('setup', P.comp, 7600, null, 'setup-7');
        tap('setup', P.openCamera, 8600, 'setup-8', 'setup-7');
        return 9100;
      },
      // Камера в режиме соревнований: памятка → ✕ → «Старт таймера» → отсчёт 3…1 →
      // запись, часы тикают.
      comp: function () {
        tap('comp', P.compClose, 1200, null, 'comp-intro', true);
        tap('comp', P.compStart, 2800, null, 'comp-count-3', true);
        at(4100, function () { frame('comp', 'comp-count-2'); });
        at(5100, function () { frame('comp', 'comp-count-1'); });
        at(6100, function () { frame('comp', 'comp-run-0', true); });
        for (var i = 1; i <= 5; i++) (function (i) { at(6100 + i * 1000, function () { frame('comp', 'comp-run-' + i); }); })(i);
        return 11600;
      }
    };

    // Слоты: [левый, центр, правый, за спиной]. Шаг: центр → влево, правый → в центр,
    // из-за спины → вправо, левый → за спину.
    var SLOTS = ['s-left', 's-mid', 's-right', 's-back'];
    var order = ['setup', 'run', 'results', 'comp'];
    function place() {
      order.forEach(function (k, j) {
        var p = el[k];
        p.classList.remove('p-left', 'p-mid', 'p-right', 'p-back', 's-left', 's-mid', 's-right', 's-back');
        p.classList.add(SLOTS[j]);
      });
    }
    function play() {
      var dur = scene[order[1]]();
      at(dur, function () {
        order = [order[1], order[2], order[3], order[0]];
        place();
        at(1100, function () { reset[order[3]](); });
        at(1100, play);
      });
    }

    var running = false;
    function start() {
      if (running || !ready) return;
      running = true;
      if (!box.classList.contains('live')) {
        // Первый запуск: слоты = статичный веер, переносим без анимации.
        var ph = box.querySelectorAll('.phone');
        ph.forEach(function (p) { p.style.transition = 'none'; });
        box.classList.add('live');
        place();
        void box.offsetWidth;
        ph.forEach(function (p) { p.style.transition = ''; });
      }
      Object.keys(reset).forEach(function (k) { reset[k](); });
      at(500, play);
    }
    function stop() {
      if (!running) return;
      running = false;
      timers.forEach(clearTimeout); timers = [];
      raf.forEach(cancelAnimationFrame); raf = [];
      [].forEach.call(box.querySelectorAll('.anim .on'), function (im) { im.classList.remove('on'); });
      ringStop();
    }

    // Кадры грузим после страницы и запускаем, когда все готовы: иначе тик мигает пустотой.
    var ready = false, onScreen = false;
    function sync() { if (onScreen && !document.hidden) start(); else stop(); }
    function preload() {
      Promise.all(Object.keys(src).map(function (n) {
        var im = new Image();
        im.src = src[n];
        var done = im.decode ? im.decode().catch(function () {}) : Promise.resolve();
        // Прокрутка настройки = высота длинного кадра минус экран (в px лендинга).
        if (n === 'setup-tall') done = done.then(function () { SETUP_SCROLL = im.naturalHeight * (390 * S / im.naturalWidth) - 608; });
        return done;
      })).then(function () { ready = true; sync(); });
    }
    if (document.readyState === 'complete') preload(); else window.addEventListener('load', preload);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) { onScreen = e[0].isIntersecting; sync(); }).observe(box);
    } else { onScreen = true; }
    document.addEventListener('visibilitychange', sync);
  }

})();
