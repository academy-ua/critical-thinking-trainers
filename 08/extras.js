/*
 * Аркуш 8: асинхронний «Зіпсований телефон» без групи.
 * Студент один раз читає повідомлення (15 с), переказує з пам’яті, тренажер порівнює переказ із 5 фактами оригіналу
 * і показує модельований ланцюжок із 5 учасників. Рушій не змінюється: стан вправи – в окремому ключі localStorage,
 * результат записується у звичайне поле тренажера (тож потрапляє у PDF).
 */
(function () {
  'use strict';
  var ENGINE_KEY = 'ctt-trainer-08', KEY = ENGINE_KEY + '-x', READ_SEC = 15;
  var X = {};
  try { if (!localStorage.getItem(ENGINE_KEY)) localStorage.removeItem(KEY); X = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { X = {}; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(X)); } catch (e) { } }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var ORIGINAL = 'У середу о 15:40 у корпусі № 2 лаборантка Ірина Мельник випадково залила водою 3 ноутбуки. Ремонт коштуватиме 12 000 гривень, гроші виділить університет.';

  // 5 фактів: [назва, оригінал, повна відповідність, часткова]
  var FACTS = [
    ['Хто', 'лаборантка Ірина Мельник', function (t) { return /ірин/.test(t) && /мельник/.test(t); }, function (t) { return /ірин|мельник|лаборант/.test(t); }],
    ['Що', 'залила водою 3 ноутбуки', function (t) { return /ноутбук/.test(t) && /вод/.test(t) && /(^|\D)3(\D|$)|три|трьох/.test(t); }, function (t) { return /ноутбук|залил|розлил/.test(t); }],
    ['Де', 'у корпусі № 2', function (t) { return /корпус\D{0,6}2|друг[а-яіїєґ]*\s+корпус/.test(t); }, function (t) { return /корпус/.test(t); }],
    ['Коли', 'у середу о 15:40', function (t) { return /серед/.test(t) && /15\s*[:.]\s*40/.test(t); }, function (t) { return /серед|15\s*[:.]?\s*40|15|четвер/.test(t); }],
    ['Скільки', 'ремонт 12 000 гривень', function (t) { return /12\s*000|12\s*тис|дванадцят/.test(t); }, function (t) { return /ремонт|тисяч|грн|гривень/.test(t); }]
  ];
  // Слова, яких не було в оригіналі: ознака доданих деталей
  var EXTRA = [[/кав|чай|сік/, 'інша рідина замість води'], [/знову|вкотре|постійно/, '«знову» (повторюваність)'], [/студент/, 'студенти'],
    [/платит|штраф|скинут/, 'хтось платитиме чи буде покараний'], [/звільн/, 'звільнення'], [/комп.ютер|техні/, 'узагальнення до «техніки» чи «комп’ютерів»']];

  // Модельований ланцюжок (учасники 2–6), кожен переказує попереднього
  var CHAIN = [
    ['2', 'У середу десь о четвертій у другому корпусі лаборантка Ірина залила водою три ноутбуки. Ремонт – 12 тисяч, платить університет.'],
    ['3', 'У середу в другому корпусі лаборантка залила кавою три ноутбуки, ремонт тисяч на 12.'],
    ['4', 'Цього тижня в корпусі лаборантка залила кавою купу ноутбуків, ремонт – десятки тисяч.'],
    ['5', 'Лаборантка знову зіпсувала всю техніку в корпусі, тепер ремонт на десятки тисяч, і платити будуть студенти.'],
    ['6', 'Через лаборантку студентів змусять скинутися на зламані комп’ютери.']
  ];
  var TRACK = [
    ['Хто', 'Прізвище зникло на учаснику 2, ім’я – на 3, «лаборантка» стала «винною» на 6'],
    ['Що', '«Вода» стала «кавою» на 3, «3 ноутбуки» – «купою» на 4 і «всією технікою» на 5'],
    ['Де', '«Корпус № 2» став просто «корпусом» на 4'],
    ['Коли', '«15:40» стало «десь о четвертій» на 2, «середа» – «цього тижня» на 4, на 5 час зник'],
    ['Скільки', '«12 000» стало «десятками тисяч» на 4; «платить університет» перетворилося на «платити будуть студенти» на 5']
  ];

  var css = 'body:not(.x-read) [data-xshow="read"],body:not(.x-read) [data-task="retell"]{display:none}' +
    'body.x-read [data-xhide="read"]{display:none}' +
    'body:not(.x-done) [data-xshow="done"],body:not(.x-done) [data-task="cmp"],body:not(.x-done) [data-task="rumor"],body:not(.x-done) [data-task="conseq"],body:not(.x-done) [data-task="reflect"]{display:none}' +
    'body.x-done [data-xhide="done"]{display:none}' +
    '.x-overlay{position:fixed;inset:0;background:#111;z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;padding:20px}' +
    '.x-overlay .x-msg{background:#fff;color:#111;max-width:720px;font-size:1.35rem;line-height:1.5;padding:24px 28px;border-radius:10px}' +
    '.x-overlay .x-bar{height:6px;background:#c9b458;margin-top:14px;width:min(720px,90vw);transform-origin:left}' +
    '.x-res td,.x-res th{border:1px solid var(--line);padding:5px 7px;text-align:left;vertical-align:top}.x-res{border-collapse:collapse;width:100%;margin:8px 0;font-size:.92rem}' +
    '.x-ok{color:var(--green);font-weight:700}.x-half{color:#b26a00;font-weight:700}.x-bad{color:var(--red);font-weight:700}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function field(task, id) { return $('[data-task="' + task + '"] [data-field="' + id + '"] textarea'); }
  function setField(task, id, value) {
    var el = field(task, id);
    if (el && el.value !== value) { el.readOnly = false; el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); }
  }

  function read() {
    if (X.read) return;
    X.read = true; save();
    var ov = document.createElement('div'); ov.className = 'x-overlay';
    ov.innerHTML = '<p>Запам’ятайте повідомлення. Воно зникне через ' + READ_SEC + ' секунд.</p><div class="x-msg">' + esc(ORIGINAL) + '</div><div class="x-bar"></div>';
    document.body.appendChild(ov);
    var bar = $('.x-bar', ov), t0 = Date.now();
    var iv = setInterval(function () {
      var p = (Date.now() - t0) / (READ_SEC * 1000);
      bar.style.transform = 'scaleX(' + Math.max(0, 1 - p) + ')';
      if (p >= 1) { clearInterval(iv); ov.remove(); apply(); }
    }, 100);
  }

  function compare() {
    var msg = $('#x-cmsg');
    if (!X.result) {
      var el = field('retell', 'text');
      var raw = el ? el.value.trim() : '';
      if (raw.length < 40) { if (msg) { msg.className = 'status warn'; msg.textContent = 'Спершу перекажіть повідомлення (щонайменше 40 символів).'; } return; }
      var t = raw.toLowerCase().replace(/[’'ʼ`]/g, '’');
      var rows = FACTS.map(function (f) { var s = f[2](t) ? 1 : f[3](t) ? 0.5 : 0; return { name: f[0], orig: f[1], s: s }; });
      var extra = EXTRA.filter(function (e) { return e[0].test(t); }).map(function (e) { return e[1]; });
      var full = rows.filter(function (r) { return r.s === 1; }).length, half = rows.filter(function (r) { return r.s === 0.5; }).length;
      var sum = 'Мій переказ: «' + raw + '». Збережено повністю: ' + full + ' з 5 фактів, частково: ' + half + ', втрачено: ' + (5 - full - half) + '. ' +
        rows.map(function (r) { return r.name + ' (' + r.orig + '): ' + (r.s === 1 ? 'збережено' : r.s ? 'частково' : 'втрачено'); }).join('; ') + '. ' +
        (extra.length ? 'Додані деталі, яких не було: ' + extra.join(', ') + '.' : 'Нових деталей не додано.');
      X.result = { rows: rows, extra: extra, sum: sum, raw: raw, full: full, half: half }; save();
    }
    apply();
  }
  function resultHtml() {
    var r = X.result; if (!r) return '';
    return '<p><b>Оригінал:</b> ' + esc(ORIGINAL) + '</p><p><b>Ваш переказ:</b> ' + esc(r.raw) + '</p>' +
      '<table class="x-res"><tr><th>Факт</th><th>В оригіналі</th><th>У вашому переказі</th></tr>' +
      r.rows.map(function (x) { return '<tr><td>' + x.name + '</td><td>' + esc(x.orig) + '</td><td class="' + (x.s === 1 ? 'x-ok">✓ збережено' : x.s ? 'x-half">◐ частково' : 'x-bad">✗ втрачено') + '</td></tr>'; }).join('') +
      '</table><p>Збережено повністю: <b>' + r.full + ' з 5</b>' + (r.half ? ', частково: ' + r.half : '') + '. ' +
      (r.extra.length ? 'Ви додали деталі, яких не було: ' + esc(r.extra.join(', ')) + '.' : 'Нових деталей ви не додали.') + '</p>' +
      '<p class="note">Перевірка шукає ключові слова й числа, тож вільний переказ іноді оцінюється неточно. Якщо бачите помилку, напишіть про це нижче в завданні «Наслідки».</p>' +
      '<h3>Ланцюжок далі: учасники 2–6</h3><p>Так зазвичай змінюється повідомлення, коли його передають далі ще п’ятьом людям (змодельований приклад).</p>' +
      '<table class="x-res"><tr><th>Учасник</th><th>Що він передав далі</th></tr><tr><td>1 (оригінал)</td><td>' + esc(ORIGINAL) + '</td></tr>' +
      CHAIN.map(function (c) { return '<tr><td>' + c[0] + '</td><td>' + esc(c[1]) + '</td></tr>'; }).join('') + '</table>' +
      '<table class="x-res"><tr><th>Факт</th><th>Де зник або змінився</th></tr>' + TRACK.map(function (c) { return '<tr><td>' + c[0] + '</td><td>' + esc(c[1]) + '</td></tr>'; }).join('') + '</table>';
  }

  var busy = false;
  function apply() {
    if (busy) return; busy = true;
    try {
      document.body.classList.toggle('x-read', !!X.read);
      document.body.classList.toggle('x-done', !!X.result);
      if (X.result) {
        var el = field('retell', 'text'); if (el) el.readOnly = true;
        setField('cmp', 'auto', X.result.sum);
        var box = $('#x-cres'); if (box && !box.innerHTML) box.innerHTML = resultHtml();
      }
      $$('[data-task="cmp"] [data-field="auto"] textarea').forEach(function (t) { t.readOnly = true; });
    } finally { busy = false; }
  }
  var pending = false;
  new MutationObserver(function () { if (pending) return; pending = true; setTimeout(function () { pending = false; apply(); }, 0); })
    .observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', apply);

  window.X08 = { read: read, compare: compare };
})();
