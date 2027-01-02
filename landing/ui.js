// Общее поведение страниц сайта: шапка с меню, едущие переключатели, степперы, цифры и дорожка таймера, ролики.
// Без библиотек, подключается первым: home.js и timer.js берут отсюда window.FITMER_UI. Спека — docs/infrastructure/site.md.
(function () {
  var calm = matchMedia('(prefers-reduced-motion: reduce)');
  function $(s, r) { return (r || document).querySelector(s); }
  function all(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function mmss(t) { return Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2); }
  function smooth() { return calm.matches ? 'auto' : 'smooth'; }

  // ---------- переключатели и списки с едущей плашкой ----------
  // Плашка едет и под кнопками, и под ссылками (режимы на страницах таймеров).
  function buttons(box) { return [].filter.call(box.children, function (c) { return c.tagName === 'BUTTON'; }); }
  function slide(box) {
    var el = [].filter.call(box.children, function (b) { return b.getAttribute('aria-pressed') === 'true' || b.hasAttribute('aria-current'); })[0], s = box.style;
    box.classList.toggle('none', !el);
    if (!el) return;
    if (box.classList.contains('pick')) { s.setProperty('--y', el.offsetTop + 'px'); s.setProperty('--h', el.offsetHeight + 'px'); }
    else { s.setProperty('--x', el.offsetLeft + 'px'); s.setProperty('--w', el.offsetWidth + 'px'); }
  }
  // Карточка под строкой на телефоне: старая сворачивается, новая разворачивается, нажатая строка стоит под пальцем.
  function unfold(box, keep, from, card, ghost) {
    var h1 = card.offsetHeight, h0 = ghost.offsetHeight, top = keep.getBoundingClientRect().top, t0 = 0, on = true;
    var cs = getComputedStyle(card), mb = parseFloat(cs.marginBottom), mt = parseFloat(cs.marginTop);
    function put(el, h, k) {
      el.style.clipPath = 'inset(0 0 ' + (h * (1 - k)).toFixed(1) + 'px 0 round 28px)';
      el.style.marginBottom = mb - (h + mt + mb) * (1 - k) + 'px';
      el.style.opacity = Math.min(1, k * 2.2);
    }
    function hold() { var d = keep.getBoundingClientRect().top - top; if (Math.abs(d) > .5) scrollBy(0, d); }
    function end() {
      on = false; ghost.remove(); box.classList.remove('moving'); box.fold = null;
      card.style.clipPath = card.style.marginBottom = card.style.opacity = '';
      hold(); slide(box);
    }
    function step(now) {
      if (!on) return;
      t0 = t0 || now;
      var x = Math.min(1, (now - t0) / 460), e = x < .5 ? 4 * x * x * x : 1 - Math.pow(2 - 2 * x, 3) / 2;
      put(card, h1, e); put(ghost, h0, 1 - e); hold();
      box.style.setProperty('--y', from.offsetTop + (keep.offsetTop - from.offsetTop) * e + 'px');
      if (x < 1) requestAnimationFrame(step); else end();
    }
    box.fold = end; box.classList.add('moving');
    put(card, h1, 0); put(ghost, h0, 1); hold(); requestAnimationFrame(step);
  }
  function choose(box, i, quiet) {
    var bs = buttons(box), id = box.getAttribute('data-for'), pane = id && $('[data-pane="' + id + '"]'), card = pane && pane.parentNode, from, ghost;
    if (box.fold) box.fold();
    if (pane) {
      box.home = box.home || card.parentNode;
      // На телефоне карточка раскрывается прямо под нажатой строкой.
      if (innerWidth <= 1100) {
        from = card.previousElementSibling;
        if (from !== bs[i]) {
          var y = bs[i].getBoundingClientRect().top;
          if (!quiet && !calm.matches && card.parentNode === box) {
            ghost = card.cloneNode(true); ghost.inert = true; ghost.setAttribute('aria-hidden', 'true');
            $('[data-pane]', ghost).removeAttribute('data-pane'); card.before(ghost);
          }
          bs[i].after(card);
          if (!quiet) scrollBy(0, bs[i].getBoundingClientRect().top - y);
        }
      } else if (card.parentNode !== box.home) box.home.appendChild(card);
      [].forEach.call(pane.children, function (c, k) { c.classList.toggle('on', k === i); c.inert = k !== i; });
      // Кнопка и ссылка у карточки общие: меняется текст, а они стоят.
      var d = pane.children[i].dataset, more = $('.b .more', card);
      $('[data-run]', card).dataset.run = d.set;
      if (more) { more.href = d.href; more.dataset.gc = 'wod-' + d.key; }
    }
    bs.forEach(function (b, k) { b.setAttribute('aria-pressed', k === i); });
    slide(box);
    if (i < 0) return;
    if (ghost) unfold(box, bs[i], from, card, ghost);
    if (box.scrollWidth > box.clientWidth + 1) box.scrollTo({ left: bs[i].offsetLeft - 40, behavior: smooth() });
  }
  function pressed(box) { return (buttons(box).findIndex(function (b) { return b.getAttribute('aria-pressed') === 'true'; })); }
  all('.seg, .pick').forEach(function (box) {
    buttons(box).forEach(function (b, i) { b.addEventListener('click', function () { choose(box, i); box.dispatchEvent(new CustomEvent('pick', { detail: i })); }); });
    choose(box, pressed(box), true);
    if (window.ResizeObserver) new ResizeObserver(function () { slide(box); }).observe(box);
    // Шрифт пришёл позже разметки: строки стали другой высоты, а сам список мог не измениться.
    if (document.fonts) document.fonts.ready.then(function () { slide(box); });
    if (box.classList.contains('pick')) matchMedia('(max-width: 1100px)').addEventListener('change', function () { choose(box, pressed(box), true); });
  });

  // ---------- степпер ----------
  // Число меняют кнопками, стрелками (Page Up/Down — крупнее) или печатают.
  function stepper(el, fn) {
    var out = $('output', el), box = out.parentNode, inp = $('input', el), d = el.dataset, v = +d.v, lo = +d.min, hi = +d.max, by = +d.by, late = 0, time = d.fmt === 'mmss';
    function show(n) { return time ? mmss(n) : String(n); }
    // «1:30» и просто «90» — секунды.
    function parse(t) { var a = t.split(':'); return a.length > 1 ? (parseInt(a[0], 10) || 0) * 60 + (parseInt(a[1], 10) || 0) : parseInt(t, 10); }
    function put(n, dir) {
      v = n; inp.value = show(n); inp.setAttribute('aria-valuenow', n); if (time) inp.setAttribute('aria-valuetext', show(n)); box.classList.remove('typing');
      var old = out.lastElementChild;
      if (old && old.textContent === show(n)) return;
      if (!old || calm.matches || !dir) { out.innerHTML = '<span>' + show(n) + '</span>'; return; }
      out.style.setProperty('--d', dir);
      all('.ou', out).forEach(function (x) { x.remove(); });
      old.className = 'ou';
      var s = document.createElement('span'); s.className = 'in'; s.textContent = show(n); out.appendChild(s);
      setTimeout(function () { old.remove(); }, 280);
    }
    function go(n) {
      clearTimeout(late);
      n = Math.min(hi, Math.max(lo, n));
      var was = v;
      put(n, n > was ? 1 : n < was ? -1 : 0);
      if (n !== was) fn(n);
    }
    function typed() { var n = parse(inp.value); return isFinite(n) ? n : v; }
    put(v, 0);
    inp.addEventListener('focus', function () { inp.select(); });
    inp.addEventListener('click', function () { if (!box.classList.contains('typing')) inp.select(); });
    inp.addEventListener('input', function () {
      inp.value = inp.value.replace(time ? /[^\d:]/g : /\D/g, '').slice(0, show(hi).length);
      box.classList.add('typing'); clearTimeout(late);
      // Таймер подхватывает число после паузы: на «12» промежуточная «1» его не дёргает.
      late = setTimeout(function () {
        var n = parse(inp.value);
        if (n >= lo && n <= hi && n !== v) { v = n; out.innerHTML = '<span>' + show(n) + '</span>'; inp.setAttribute('aria-valuenow', n); fn(n); }
      }, 350);
    });
    inp.addEventListener('blur', function () { if (box.classList.contains('typing')) go(typed()); });
    inp.addEventListener('keydown', function (e) {
      var k = { ArrowUp: by, ArrowDown: -by, PageUp: by * 5, PageDown: -by * 5 }[e.key];
      if (k) go(typed() + k); else if (e.key === 'Home') go(lo); else if (e.key === 'End') go(hi); else if (e.key === 'Enter') go(typed()); else if (e.key === 'Escape') { clearTimeout(late); put(v, 0); } else return;
      e.preventDefault(); inp.select();
    });
    all('button', el).forEach(function (b, i) {
      var dir = i ? 1 : -1, wait = 0;
      function step() { go(v + dir * by); }
      function release() { clearTimeout(wait); clearInterval(wait); }
      b.addEventListener('click', step);
      // Удержание листает быстрее: до 60 раундов по одному нажатию долго.
      b.addEventListener('pointerdown', function () { release(); wait = setTimeout(function () { wait = setInterval(step, 110); }, 450); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (e) { b.addEventListener(e, release); });
    });
    return function (n) { put(n, n > v ? 1 : n < v ? -1 : 0); };
  }

  // ---------- таймер: дорожка, надписи, цифры ----------
  // Дорожка перетекает из режима в режим: те же полоски меняют ширину, лишние схлопываются в конце.
  // list — полоски [класс, доля].
  function bars(tr, list) {
    var ks = tr.children, first = !ks.length, i;
    while (ks.length < list.length) {
      var e = document.createElement('i');
      if (!first) { e.style.setProperty('--f', 0); e.className = 'gone'; }
      tr.appendChild(e);
    }
    void tr.offsetWidth;
    for (i = 0; i < ks.length; i++) {
      ks[i].style.removeProperty('--p'); ks[i].textContent = '';
      if (list[i]) { ks[i].className = list[i][0]; ks[i].style.setProperty('--f', list[i][1]); }
      else { ks[i].classList.add('gone'); ks[i].style.setProperty('--f', 0); }
    }
    tr.classList.toggle('many', list.length > 30);
    clearTimeout(tr.trim);
    tr.trim = setTimeout(function () { while (ks.length > list.length) tr.lastChild.remove(); }, 480);
  }
  // Надписи сменяются перекрёстно: старая уходит поверх, новая уже на месте.
  function swap(el, t) {
    if (el.dataset.s === t) return null;
    el.dataset.s = t;
    all('.bye', el).forEach(function (x) { x.remove(); });
    var old = el.lastElementChild, s = document.createElement('span');
    s.textContent = t;
    if (old && !calm.matches) { old.className = 'bye'; old.setAttribute('aria-hidden', 'true'); setTimeout(function () { old.remove(); }, 220); } else el.textContent = '';
    el.appendChild(s);
    return s;
  }
  // Цифры прижаты к секундам: при 4:00 → 12:00 новая цифра раздвигается слева, остальные стоят.
  function clock(c, t) {
    var old = c.dataset.v, ks, e;
    if (old === t) return;
    c.dataset.v = t; c.setAttribute('aria-label', t); c.style.setProperty('--k', t.length > 4 ? .8 : 1);
    if (!old) c.textContent = '';
    all('.no', c).forEach(function (x) { x.remove(); });
    ks = all('div', c);
    while (ks.length > t.length) { e = ks.shift(); e.classList.add('no'); setTimeout(function (x) { if (x.classList.contains('no')) x.remove(); }, 430, e); }
    while (ks.length < t.length) {
      e = document.createElement('div'); e.innerHTML = '<span></span>';
      if (old && !calm.matches) e.className = 'no';
      c.insertBefore(e, ks[0] || null); ks.unshift(e);
    }
    void c.offsetWidth;
    t.split('').forEach(function (ch, i) {
      var k = ks[i], cl = ch === ':' ? 'c' : 'n', same = k.textContent === ch;
      if (!same) k.innerHTML = '<span>' + ch + '</span>';
      if (cl === 'n' && old && (!same || k.classList.contains('flip'))) cl += ' flip';
      k.className = cl;
    });
  }
  // ---------- шапка ----------
  var hd = $('.hd'), nav = $('.nav'), pops = all('[data-pop]', hd);
  function pop(b) { return document.getElementById(b.dataset.pop); }
  function shut(keep) { pops.forEach(function (b) { if (b !== keep) { b.setAttribute('aria-expanded', 'false'); pop(b).classList.remove('open'); } }); }
  all('.nav > a, .nav > div > button', hd).forEach(function (a) {
    a.addEventListener('pointerenter', function () {
      var r = a.getBoundingClientRect(), n = nav.getBoundingClientRect();
      nav.style.setProperty('--x', r.left - n.left + 'px'); nav.style.setProperty('--w', r.width + 'px');
    });
  });
  pops.forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      var on = b.getAttribute('aria-expanded') !== 'true';
      shut(b); b.setAttribute('aria-expanded', on); pop(b).classList.toggle('open', on);
    });
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.pop, .sheet')) shut(); });
  hd.addEventListener('focusout', function (e) { if (e.relatedTarget && !e.relatedTarget.closest('.pop, .sheet, [aria-expanded=true]')) shut(); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var on = pops.filter(function (b) { return b.getAttribute('aria-expanded') === 'true'; })[0];
    shut(); if (on) on.focus();
  });
  var held = matchMedia('(hover: none)').matches ? 'held' : 'stuck';
  function stick() { hd.classList.toggle(held, scrollY > (hd.classList.contains('over') ? 40 : 4)); }
  addEventListener('scroll', stick, { passive: true }); stick();

  // ---------- тема ----------
  // Ставит её theme.js в <head>; здесь кнопка, подпись к ней и цвет панели браузера.
  var root = document.documentElement, themes = all('[data-theme-btn]'), bar = $('meta[name=theme-color]');
  function theme() {
    var light = root.dataset.theme === 'light';
    themes.forEach(function (b) { b.setAttribute('aria-label', light ? b.dataset.light : b.dataset.dark); });
    if (bar) bar.content = light ? '#f1f5f3' : '#1f242b';
  }
  addEventListener('fitmer-theme', theme); theme();
  themes.forEach(function (b) {
    b.addEventListener('click', function () {
      root.classList.add('recolor');
      window.FITMER_THEME(root.dataset.theme === 'light' ? 'dark' : 'light');
      void root.offsetWidth; requestAnimationFrame(function () { root.classList.remove('recolor'); });
    });
  });
  // На бумаге тёмная тема — это белый текст на белом.
  var paper;
  addEventListener('beforeprint', function () { paper = root.dataset.theme; root.dataset.theme = 'light'; });
  addEventListener('afterprint', function () { root.dataset.theme = paper; });

  // ---------- переходы внутри страницы ----------
  // UI.open(id, jump) страница может заменить: на главной #emom выбирает режим.
  function open(id, jump) {
    var to = id && document.getElementById(id);
    if (!to || !jump) return false;
    to.scrollIntoView({ behavior: smooth(), block: 'start' });
    to.tabIndex = -1; to.style.outline = 'none'; to.focus({ preventScroll: true });
    return true;
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href*="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.origin !== location.origin || a.pathname !== location.pathname) return;
    if (!UI.open(a.hash.slice(1), true)) return;
    e.preventDefault(); shut();
    history.pushState(null, '', a.hash);
  });
  // Язык служебных страниц — параметр ?lang=: остальной адрес (код, план, числа калькулятора) сохраняем.
  all('a[hreflang][href^="?lang="]').forEach(function (a) {
    a.addEventListener('click', function () {
      var u = new URL(location.href); u.searchParams.set('lang', a.hreflang); a.href = u;
    });
  });

  // ---------- живое идёт, только пока видно; при «уменьшить движение» стоит ----------
  function visible(el, fn) {
    if (!calm.matches && 'IntersectionObserver' in window) new IntersectionObserver(function (e) { fn(e[e.length - 1].isIntersecting); }).observe(el);
  }
  function each(sel, fn) {
    all(sel).forEach(function (el) { var id = 0, step = fn(el); visible(el, function (on) { clearInterval(id); if (on) id = setInterval(step, 1000); }); });
  }
  function two(n) { return ('0' + n).slice(-2); }
  each('[data-burn]', function (e) { var t = +e.dataset.burn; return function () { t++; e.textContent = two(Math.floor(t / 60)) + ':' + two(t % 60); }; });
  function play(m, on) {
    var ph = m.closest('.live'); if (ph) ph.classList.toggle('on', on);
    if (on) { var p = m.play(); if (p) p.catch(function () {}); } else m.pause();
  }
  all('video.cl').forEach(function (m) { m.muted = true; if (!m.closest('.how4')) visible(m, function (on) { play(m, on); }); });
  // Ряд телефонов: играет один. От двух роликов сразу Chrome переводит страницу на 30 кадров.
  // С мышью — тот, на который навели, на тач-экране — ближайший к центру.
  all('.how4').forEach(function (row) {
    var ms = all('video.cl', row), now = null, seen = false, wait = 0;
    function pick(m) { if (m === now) return; if (now) play(now, false); now = m; if (m) play(m, true); }
    function near() {
      wait = 0; if (!seen) return pick(null);
      var best = null, min = 1e9;
      ms.forEach(function (m) { var r = m.getBoundingClientRect(), d = Math.hypot(r.left + r.width / 2 - innerWidth / 2, r.top + r.height / 2 - innerHeight / 2); if (d < min) { min = d; best = m; } });
      pick(best);
    }
    function later() { if (!wait) wait = setTimeout(near, 120); }
    var mouse = matchMedia('(hover: hover)').matches;
    visible(row, function (on) { seen = on; if (!mouse) return near(); if (on) ms.forEach(function (m) { m.preload = 'auto'; }); else pick(null); });
    if (calm.matches) return;
    if (mouse) ms.forEach(function (m) { var li = m.closest('li'); li.addEventListener('mouseenter', function () { pick(m); }); li.addEventListener('mouseleave', function () { pick(null); }); });
    else { row.addEventListener('scroll', later, { passive: true }); addEventListener('scroll', later, { passive: true }); }
  });

  var UI = window.FITMER_UI = { $: $, all: all, mmss: mmss, calm: calm, smooth: smooth, choose: choose, slide: slide, stepper: stepper, bars: bars, swap: swap, clock: clock, shut: shut, open: open, each: each, two: two };
})();
