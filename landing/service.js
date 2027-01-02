// Шапка и подвал служебных страниц. Язык страница выбирает сама (<html lang> по ?lang= или языку браузера),
// поэтому разметка обоих языков лежит в chrome.js (собирает build_landing.py). Подключается раньше ui.js: он ищет шапку.
// <body data-chrome="mini|full" data-ch="метка сторов" [data-one-lang]>, window.FITMER_GET — свой заголовок полосы установки.
(function () {
  var body = document.body, site = document.querySelector('.site');
  var lang = document.documentElement.lang.slice(0, 2) === 'ru' ? 'ru' : 'en', all = window.FITMER_CHROME;
  if (!all || !site) return;
  var ch = body.dataset.ch || (lang === 'ru' ? 'site-ru' : 'site'), parts = all[lang][body.dataset.chrome === 'mini' ? 'mini' : 'full'];
  site.insertAdjacentHTML('afterbegin', parts[0]);
  site.insertAdjacentHTML('beforeend', parts[1].replace(/__CH__/g, ch));
  site.querySelectorAll('.hd a[href*="__CH__"]').forEach(function (a) { a.href = a.getAttribute('href').replace(/__CH__/g, ch); });
  if (window.FITMER_GET) site.querySelector('.get h2').textContent = window.FITMER_GET;
  if (body.hasAttribute('data-one-lang')) site.querySelectorAll('.hd .lang, .hd .langs, .hd .sheet details').forEach(function (e) { e.remove(); });
  if (lang === 'ru') document.querySelectorAll('main .store img').forEach(function (img) {
    img.src = img.getAttribute('src').replace('-en.', '-ru.');
    if (img.dataset.ruAlt) img.alt = img.dataset.ruAlt;
  });
})();
