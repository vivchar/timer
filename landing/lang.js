// Языки сайта (лендинг и /compete): подсказка «есть версия на вашем языке» и меню языков.
// Данные кладёт сборка (tools/web-site/build_landing.py) в window.FITMER_LANGS:
// { cur: 'de', pages: { en: { u: '/', t: 'English version →' }, ... } }.
(function () {
  var L = window.FITMER_LANGS;
  if (!L) return;
  var cur = L.cur, pages = L.pages;
  // Канал из адреса (?ch=youtube) переносим в ссылки на другие языки.
  var ch = '';
  try { ch = (new URLSearchParams(location.search).get('ch') || '').toLowerCase(); } catch (e) {}
  var withCh = function (u) { return /^[a-z0-9_-]{1,32}$/.test(ch) ? u + '?ch=' + encodeURIComponent(ch) : u; };

  // Язык браузера → язык сайта: первый из navigator.languages, который у нас есть.
  // Белорусский и казахский чаще читают по-русски; норвежский: no/nn → nb.
  var alias = { be: 'ru', kk: 'ru', no: 'nb', nn: 'nb' };
  var want = null;
  var list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
  for (var i = 0; i < list.length && !want; i++) {
    var code = String(list[i]).toLowerCase().split('-')[0];
    code = alias[code] || code;
    if (pages[code]) want = code;
  }
  // Без автоперехода: только ссылка. Язык браузера не наш — предлагаем английский.
  var target = want || 'en';
  var hint = document.getElementById('lang-hint');
  if (hint && target !== cur && pages[target]) {
    hint.href = withCh(pages[target].u);
    hint.textContent = pages[target].t;
    hint.lang = target;
    hint.hreflang = target;
    hint.dir = target === 'ar' ? 'rtl' : 'ltr';
    hint.classList.add('on');
  }

  // Меню языков: отмечаем текущий, закрываем по клику мимо и по Esc.
  var box = document.getElementById('lang');
  if (box) {
    var a = box.querySelector('a[hreflang="' + cur + '"]');
    if (a) a.setAttribute('aria-current', 'page');
    document.addEventListener('click', function (e) { if (!box.contains(e.target)) box.open = false; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') box.open = false; });
  }
})();
