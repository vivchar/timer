// Языки сайта (лендинг и /compete): меню языков. Подсказку «есть версия на вашем языке»
// убрали 2026-12-15 по просьбе владельца: язык меняют в шапке.
// Плюс мобильное меню ☰ (details.menu): запрет прокрутки под ним, закрытие по ссылке и Esc.
// Текущий язык кладёт сборка (tools/web-site/build_landing.py) в window.FITMER_LANGS.cur.
(function () {
  var menu = document.getElementById('menu');
  if (menu) {
    menu.addEventListener('toggle', function () { document.documentElement.classList.toggle('menu-on', menu.open); });
    menu.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', function () { menu.open = false; }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') menu.open = false; });
  }
  // Шапка лендинга: пока на экране раздел «Комплексы» (#workouts), подчёркнут он, а не «Приложение».
  var wods = document.getElementById('workouts');
  if (wods) {
    var tabs = function (sel) { return [].slice.call(document.querySelectorAll(sel)); };
    var appLinks = tabs('.nav a[aria-current="page"], .menu-panel nav a[aria-current="page"]');
    var wodLinks = tabs('.nav a[href$="#workouts"], .menu-panel nav a[href$="#workouts"]');
    var shown = null, queued = false;
    var spy = function () {
      queued = false;
      var r = wods.getBoundingClientRect();
      var on = r.top < innerHeight * 0.45 && r.bottom > 90;
      if (on === shown) return;
      shown = on;
      appLinks.forEach(function (a) { on ? a.removeAttribute('aria-current') : a.setAttribute('aria-current', 'page'); });
      wodLinks.forEach(function (a) { on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
    };
    addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(spy); } }, { passive: true });
    addEventListener('hashchange', spy);
    spy();
  }

  var L = window.FITMER_LANGS;
  if (!L) return;
  var cur = L.cur;

  // Меню языков: отмечаем текущий, закрываем по клику мимо и по Esc.
  var box = document.getElementById('lang');
  if (box) {
    document.querySelectorAll('a[hreflang="' + cur + '"]').forEach(function (a) { a.setAttribute('aria-current', 'page'); });
    document.addEventListener('click', function (e) { if (!box.contains(e.target)) box.open = false; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') box.open = false; });
  }
})();
