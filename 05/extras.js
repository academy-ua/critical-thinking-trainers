/*
 * Аркуш 5: асинхронні вправи без викладача.
 * «Хто вони насправді?» – розкриття біографій після оцінок; «Свідок злочину» – анімована сцена (один перегляд),
 * приховані до перегляду запитання, автопорівняння з правдою. Рушій не змінюється: стан вправ – в окремому ключі
 * localStorage, результати записуються у звичайні поля тренажера (тож потрапляють у PDF).
 */
(function () {
  'use strict';
  var ENGINE_KEY = 'ctt-trainer-05', KEY = ENGINE_KEY + '-x';
  var X = {};
  try { if (!localStorage.getItem(ENGINE_KEY)) localStorage.removeItem(KEY); X = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { X = {}; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(X)); } catch (e) { } }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // Що ховати, доки не виконано попередній крок
  var GATES = { revealed: ['reveal', 'halo', 'antihalo'], seen: ['witness', 'wcheck'], checked: ['memory', 'loftus', 'wconcl'] };
  var css = '';
  Object.keys(GATES).forEach(function (g) {
    css += 'body:not(.x-' + g + ') [data-xshow="' + g + '"],' + GATES[g].map(function (id) { return 'body:not(.x-' + g + ') [data-task="' + id + '"]'; }).join(',') + '{display:none}';
    css += 'body.x-' + g + ' [data-xhide="' + g + '"]{display:none}';
  });
  css += '.x-overlay{position:fixed;inset:0;background:#111;z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff}' +
    '.x-overlay svg{width:min(96vw,900px);height:auto;background:#fff;border-radius:8px}.x-overlay .x-cap{margin:10px;font-size:1rem;opacity:.8}' +
    '.x-res td,.x-res th{border:1px solid var(--line);padding:5px 7px;text-align:left;vertical-align:top}.x-res{border-collapse:collapse;width:100%;margin:8px 0;font-size:.92rem}' +
    '.x-ok{color:var(--green);font-weight:700}.x-bad{color:var(--red);font-weight:700}.x-bio{background:#fbfaf5;border-left:4px solid #c9b458;padding:8px 12px;border-radius:6px;margin:8px 0}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // Записати значення в поле рушія (з подією input, щоб рушій зберіг його)
  function setField(task, field, value) {
    var el = $('[data-task="' + task + '"] [data-field="' + field + '"] textarea, [data-task="' + task + '"] [data-field="' + field + '"] input');
    if (el && el.value !== value) { el.readOnly = false; el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); }
  }
  function getSel(task, field) { var el = $('[data-task="' + task + '"] [data-field="' + field + '"] select'); return el ? el.value : ''; }

  // ---------- «Хто вони насправді?» ----------
  var RATE = [['c1int', 'c2int', 'Інтелект'], ['c1lead', 'c2lead', 'Лідерські якості'], ['c1hon', 'c2hon', 'Чесність']];
  function reveal() {
    var miss = RATE.some(function (r) { return !getSel('rate', r[0]) || !getSel('rate', r[1]); });
    var msg = $('#x-reveal-msg');
    if (miss) { if (msg) { msg.className = 'status warn'; msg.textContent = 'Спершу поставте всі 6 оцінок вище.'; } return; }
    X.rates = RATE.map(function (r) { return [r[2], getSel('rate', r[0]), getSel('rate', r[1])]; });
    X.revealed = true; save(); apply();
  }
  function rateTable() {
    if (!X.rates) return '';
    return '<table class="x-res"><tr><th>Ваша оцінка</th><th>Кандидат 1 (Артем)</th><th>Кандидат 2 (Олег)</th></tr>' +
      X.rates.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>'; }).join('') + '</table>';
  }

  // ---------- «Свідок злочину»: сцена ----------
  var DUR = 15;
  function person(id, body, extra) {
    return '<g id="' + id + '"><rect x="-13" y="58" width="10" height="42" rx="3" fill="#33363d"/><rect x="3" y="58" width="10" height="42" rx="3" fill="#33363d"/>' +
      '<rect x="-20" y="0" width="40" height="62" rx="12" fill="' + body + '"/><circle cx="0" cy="-16" r="16" fill="#f1c27d"/>' + (extra || '') + '</g>';
  }
  function sceneSvg() {
    return '<svg viewBox="0 0 800 450" xmlns="http://www.w3.org/2000/svg" font-family="Arial">' +
      '<rect width="800" height="330" fill="#f6efe4"/><rect y="330" width="800" height="120" fill="#e3d3bd"/>' +
      '<rect x="20" y="140" width="90" height="190" fill="#8b5a2b"/><circle cx="95" cy="240" r="5" fill="#e0c068"/><text x="30" y="130" font-size="14" fill="#555">ВИХІД</text>' +
      '<rect x="300" y="50" width="200" height="110" fill="#cfe8ff" stroke="#9aa" stroke-width="4"/><line x1="400" y1="50" x2="400" y2="160" stroke="#9aa" stroke-width="4"/>' +
      '<text x="600" y="70" font-size="22" fill="#6b4f3a">КАВ’ЯРНЯ</text>' +
      person('barista', '#7b4fa0', '<path d="M-16 -26 a16 16 0 0 1 32 0 z" fill="#222"/>').replace('<g id="barista">', '<g id="barista" transform="translate(700 175)">') +
      '<rect x="590" y="235" width="200" height="95" fill="#6b4f3a"/><rect x="590" y="228" width="200" height="10" fill="#4e3829"/>' +
      '<rect x="330" y="270" width="170" height="12" fill="#8d6e63"/><rect x="408" y="282" width="14" height="48" fill="#6d4c41"/>' +
      '<rect x="345" y="246" width="56" height="24" fill="#9e9e9e"/><rect x="341" y="266" width="66" height="5" fill="#757575"/>' +
      '<rect id="phone" x="455" y="263" width="22" height="8" rx="2" fill="#d62828"/>' +
      person('girl', '#f4c430', '<path d="M-17 -18 a17 17 0 0 1 34 0 l0 22 l-6 0 l0 -16 l-22 0 l0 16 l-6 0 z" fill="#4a2c1a"/>') +
      person('man', '#2e7d32', '<rect x="-17" y="-34" width="34" height="11" rx="4" fill="#1565c0"/><rect x="0" y="-27" width="24" height="5" rx="2" fill="#1565c0"/>') +
      '<g id="bubble" opacity="0"><rect x="0" y="0" width="300" height="46" rx="12" fill="#fff" stroke="#333" stroke-width="2"/>' +
      '<text x="12" y="29" font-size="16" fill="#111">Це ж мій телефон, я його тут забув!</text></g></svg>';
  }
  function lerp(a, b, t) { return a + (b - a) * Math.max(0, Math.min(1, t)); }
  function frame(svg, s) {
    var girl = $('#girl', svg), man = $('#man', svg), phone = $('#phone', svg), bubble = $('#bubble', svg);
    var gx = s < 3 ? 370 : lerp(370, 640, (s - 3) / 3);
    girl.setAttribute('transform', 'translate(' + gx + ' 230)');
    var mx = s < 6 ? -100 : s < 9 ? lerp(60, 450, (s - 6) / 3) : s < 12 ? 450 : lerp(450, 55, (s - 12) / 2.6);
    man.setAttribute('transform', 'translate(' + mx + ' 230)');
    man.setAttribute('opacity', s > 14.6 ? 0 : 1);
    if (s >= 9.6) { phone.setAttribute('x', mx + 14); phone.setAttribute('y', 268); phone.setAttribute('opacity', s > 14.6 ? 0 : 1); }
    var bt = s >= 9.8 && s < 12.6;
    bubble.setAttribute('opacity', bt ? 1 : 0);
    bubble.setAttribute('transform', 'translate(' + (mx - 60) + ' 120)');
    var b = $('#barista', svg); b.setAttribute('transform', 'translate(' + (700 + Math.sin(s * 3) * 6) + ' 175)');
  }
  function play() {
    if (X.seen) return;
    X.seen = true; save();
    var ov = document.createElement('div'); ov.className = 'x-overlay';
    ov.innerHTML = '<div class="x-cap">Сцена в кав’ярні. Дивіться уважно: переглянути її можна лише один раз.</div>' + sceneSvg();
    document.body.appendChild(ov);
    var svg = $('svg', ov), t0 = null;
    function tick(ts) {
      if (t0 === null) t0 = ts;
      var s = (ts - t0) / 1000;
      frame(svg, s);
      if (s < DUR) requestAnimationFrame(tick);
      else { ov.remove(); apply(); window.scrollTo(0, ($('[data-task="witness"]') || document.body).offsetTop - 80); }
    }
    frame(svg, 0); requestAnimationFrame(tick);
  }

  // Запитання до сцени: [поле, запитання, правильна відповідь, навідне?]
  var Q = window.X05_WITNESS = [
    ['q1', 'Скільки людей було в сцені?', '3', ['2', '3', '4', '5']],
    ['q2', 'Якого кольору була куртка дівчини?', 'Жовта', ['Червона', 'Біла', 'Жовта', 'Зелена']],
    ['q3', 'Якого кольору було худі чоловіка?', 'Зелене', ['Синє', 'Чорне', 'Сіре', 'Зелене']],
    ['q4', 'Що було на голові в чоловіка?', 'Синя кепка', ['Нічого', 'Капюшон', 'Синя кепка', 'Чорна шапка']],
    ['q5', 'Що він узяв зі столу?', 'Телефон', ['Гаманець', 'Телефон', 'Ноутбук', 'Ключі']],
    ['q6', 'Що він сказав?', '«Це ж мій телефон, я його тут забув!»', ['«Вибачте, це моє»', '«Не бачили мій телефон?»', '«Це ж мій телефон, я його тут забув!»', 'Він нічого не казав']],
    ['q7', 'Що робила дівчина, коли чоловік підійшов до столу?', 'Стояла біля стійки', ['Сиділа за ноутбуком', 'Розмовляла по телефону', 'Стояла біля стійки', 'Вийшла з кав’ярні']],
    ['q8', 'Якого кольору був рюкзак у чоловіка, який вибіг із кав’ярні?', 'Рюкзака не було', ['Чорний', 'Червоний', 'Синій', 'Рюкзака не було'], true],
    ['q9', 'У який бік пішов чоловік?', 'Ліворуч, у двері «Вихід»', ['Праворуч, до стійки', 'Ліворуч, у двері «Вихід»', 'Сів за інший стіл', 'Не пам’ятаю']],
    ['q10', 'Скільки тривала сцена?', 'Близько 15 секунд', ['Близько 5 секунд', 'Близько 15 секунд', 'Близько 30 секунд', 'Близько хвилини']]
  ];
  function checkWitness() {
    var msg = $('#x-wmsg');
    if (!X.witness) {
      var miss = Q.some(function (q) { return !getSel('witness', q[0]) || !getSel('witness', 'c' + q[0]); });
      if (miss) { if (msg) { msg.className = 'status warn'; msg.textContent = 'Дайте відповідь і оцініть упевненість у кожному з 10 запитань.'; } return; }
      var rows = Q.map(function (q) { var a = getSel('witness', q[0]); return { q: q[1], a: a, t: q[2], c: Number(getSel('witness', 'c' + q[0])), ok: a === q[2], lead: !!q[4] }; });
      var good = rows.filter(function (r) { return r.ok; }), bad = rows.filter(function (r) { return !r.ok; });
      var avg = function (a) { return a.length ? (a.reduce(function (s, r) { return s + r.c; }, 0) / a.length).toFixed(1).replace('.', ',') : '—'; };
      var lead = rows.filter(function (r) { return r.lead; })[0];
      var sum = 'Правильних відповідей: ' + good.length + ' з ' + rows.length + '. Середня впевненість у правильних: ' + avg(good) + ', у помилкових: ' + avg(bad) + '. ' +
        'Навідне запитання про рюкзак: ' + (lead.ok ? 'не піддався(-лася), відповів(-ла) «рюкзака не було»' : '«пригадав(-ла)» рюкзак, якого не було (' + lead.a + ')') + '. ' +
        (bad.length ? 'Помилки: ' + bad.map(function (r) { return r.q + ' – моя відповідь «' + r.a + '», правда «' + r.t + '» (упевненість ' + r.c + ')'; }).join('; ') + '.' : 'Помилок немає.');
      X.witness = { rows: rows, sum: sum }; save();
    }
    apply();
  }
  function witnessTable() {
    var w = X.witness; if (!w) return '';
    return '<table class="x-res"><tr><th>Запитання</th><th>Ваша відповідь</th><th>Упевн.</th><th>Правда</th><th></th></tr>' +
      w.rows.map(function (r) { return '<tr><td>' + esc(r.q) + (r.lead ? ' <i>(навідне)</i>' : '') + '</td><td>' + esc(r.a) + '</td><td>' + r.c + '</td><td>' + esc(r.t) + '</td><td class="' + (r.ok ? 'x-ok">✓' : 'x-bad">✗') + '</td></tr>'; }).join('') +
      '</table><p>' + esc(w.sum) + '</p>';
  }

  // ---------- застосування стану після кожного рендеру ----------
  var busy = false;
  function apply() {
    if (busy) return; busy = true;
    try {
      ['revealed', 'seen', 'checked'].forEach(function (g) { document.body.classList.toggle('x-' + g, !!(g === 'checked' ? X.witness : X[g])); });
      if (X.revealed) {
        $$('[data-task="rate"] select').forEach(function (s) { s.disabled = true; });
        var rt = $('#x-rates'); if (rt && !rt.innerHTML) rt.innerHTML = rateTable();
      }
      if (X.witness) {
        $$('[data-task="witness"] select').forEach(function (s) { s.disabled = true; });
        setField('wcheck', 'auto', X.witness.sum);
        var wr = $('#x-wres'); if (wr && !wr.innerHTML) wr.innerHTML = witnessTable();
      }
      $$('[data-task="wcheck"] [data-field="auto"] textarea').forEach(function (t) { t.readOnly = true; });
    } finally { busy = false; }
  }
  var pending = false;
  new MutationObserver(function () { if (pending) return; pending = true; setTimeout(function () { pending = false; apply(); }, 0); })
    .observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', apply);

  window.X05 = { reveal: reveal, play: play, checkWitness: checkWitness };
})();
