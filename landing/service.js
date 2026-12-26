// Шапка и подвал служебных страниц: подписи на языке страницы (страница сама ставит
// <html lang> по ?lang= или языку браузера) и ссылки на лендинг этого языка.
(function () {
  var T = {
    en: { app: 'App', workouts: 'Workouts', events: 'For events', online: 'Try online', menu: 'Menu',
          privacy: 'Privacy', terms: 'Terms', contact: 'Contact us', home: '/' },
    ru: { app: 'Приложение', workouts: 'Комплексы', events: 'Для соревнований', online: 'Онлайн', menu: 'Меню',
          privacy: 'Конфиденциальность', terms: 'Условия', contact: 'Написать нам', home: '/ru/' }
  };
  function apply() {
    var lang = (document.documentElement.lang || 'en').slice(0, 2);
    var t = T[lang] || T.en;
    document.querySelectorAll('[data-s]').forEach(function (el) { el.textContent = t[el.getAttribute('data-s')]; });
    document.querySelectorAll('[data-sh]').forEach(function (el) { el.setAttribute('href', t.home + el.getAttribute('data-sh')); });
    var m = document.querySelector('.menu summary');
    if (m) m.setAttribute('aria-label', t.menu);
  }
  apply();
  // Страницы, которые меняют язык после загрузки, зовут его ещё раз.
  window.fitmerSiteChrome = apply;
  var menu = document.getElementById('menu');
  if (menu) {
    menu.addEventListener('toggle', function () { document.documentElement.classList.toggle('menu-on', menu.open); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') menu.open = false; });
  }
})();
