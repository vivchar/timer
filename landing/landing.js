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
  if (/^[a-z0-9_-]{1,40}$/.test(urlCh)) {
    ch = urlCh;
    var fixStore = function (u) {
      if (!u) return u;
      if (u.indexOf('apps.apple.com') >= 0) return u.replace(/([?&]ct=)[^&]*/, '$1' + encodeURIComponent(ch));
      if (u.indexOf('play.google.com') >= 0) return u.replace(/(utm_source%3D)[^%&]*/, '$1' + ch);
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
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) { fin(); return; }
    var url = GC + '?p=' + encodeURIComponent(path) + '&r=' + encodeURIComponent(document.referrer.indexOf(location.origin + '/') ? document.referrer.split(/[?#]/)[0] : '') + '&rnd=' + Math.random().toString(36).slice(2);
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
  // Страница кубка считает просмотры сама, со своим каналом в пути.
  if (!document.body.hasAttribute('data-own-view')) beacon('view');
  window.FITMER_HIT = beacon;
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
    document.querySelectorAll('.stores:not(.quiet), [data-timer]').forEach(function (s) { io.observe(s); });
  }
})();
