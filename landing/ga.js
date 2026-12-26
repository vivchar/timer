// Google Analytics (GA4) для лендинга, /compete, /cup и веб-версии /online/.
// Поток задаёт страница: window.FITMER_GA = {id, text, yes, no, privacy} до этого файла.
// Без id (веб-версия /online/) — только режим согласия и плашка: gtag грузит сам Firebase SDK.
// Режим согласия: в ЕЭЗ, Великобритании и Швейцарии cookie аналитики выключены, пока
// посетитель не нажмёт «Разрешить» в плашке; в остальных странах включены сразу.
// Рекламные cookie выключены везде. Выбор храним в localStorage (fitmer_ga = yes|no).
// GoatCounter (landing.js) работает отдельно и без cookie.
(function () {
  var cfg = window.FITMER_GA;
  if (!cfg || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
  var KEY = 'fitmer_ga';
  var EEA = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT',
    'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'GB', 'CH'];
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;
  var ads = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
  function consent(kind, analytics, region) {
    var c = { analytics_storage: analytics };
    for (var k in ads) c[k] = ads[k];
    if (region) c.region = region;
    gtag('consent', kind, c);
  }
  consent('default', 'denied', EEA);
  consent('default', 'granted');
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  if (saved === 'yes') consent('update', 'granted');
  if (saved === 'no') consent('update', 'denied');
  if (cfg.id) {
    gtag('js', new Date());
    gtag('config', cfg.id);
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(cfg.id);
    document.head.appendChild(s);
  }

  // Плашка — только европейским часовым поясам и только пока нет выбора.
  var tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  if (saved || !cfg.text || !/^(Europe|Atlantic\/(Reykjavik|Canary|Madeira|Azores))\//.test(tz) ||
      /^Europe\/(Moscow|Kirov|Volgograd|Samara|Ulyanovsk|Astrakhan|Saratov|Kaliningrad|Minsk|Simferopol)$/.test(tz)) return;
  function show() {
    var bar = document.createElement('div');
    bar.setAttribute('role', 'dialog');
    bar.setAttribute('aria-live', 'polite');
    bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:9999;max-width:560px;margin:0 auto;' +
      'display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:14px 16px;border-radius:16px;' +
      'background:#121417;color:#C7CED6;font:400 14px/1.4 system-ui,-apple-system,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.25)';
    var p = document.createElement('span');
    p.style.cssText = 'flex:1 1 260px';
    p.textContent = cfg.text + ' ';
    if (cfg.privacy) {
      var a = document.createElement('a');
      a.href = '/privacy'; a.textContent = cfg.privacy;
      a.style.cssText = 'color:#FFFFFF;text-decoration:underline';
      p.appendChild(a);
    }
    bar.appendChild(p);
    function btn(label, primary, value) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = label;
      b.style.cssText = 'border:0;border-radius:999px;padding:9px 16px;font:600 14px system-ui,-apple-system,sans-serif;cursor:pointer;' +
        (primary ? 'background:#4BDE7F;color:#121417' : 'background:#2A2F36;color:#FFFFFF');
      b.addEventListener('click', function () {
        try { localStorage.setItem(KEY, value); } catch (e) {}
        consent('update', value === 'yes' ? 'granted' : 'denied');
        bar.remove();
      });
      bar.appendChild(b);
    }
    btn(cfg.no, false, 'no');
    btn(cfg.yes, true, 'yes');
    document.body.appendChild(bar);
  }
  if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
})();
