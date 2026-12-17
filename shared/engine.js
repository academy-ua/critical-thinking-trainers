/*
 * Спільний рушій тренажерів. Кожен тренажер описує свій зміст у data.js
 * (window.TRAINER = {...}) і викликає Trainer.start(window.TRAINER).
 *
 * Типи завдань:
 *   info     — текст без відповіді (html)
 *   classify — пункти розкласти за спільними категоріями (кнопки або список)
 *   mcq      — у кожного пункту власні варіанти відповіді
 *   scale    — оцінка 1–5 з допустимим діапазоном і поясненням «чому»
 *   open     — відкрите завдання: поля, чек-лист критеріїв, самопідтвердження
 *
 * Оцінювання: блок з автоперевіркою вважається пройденим, коли всі пункти правильні.
 * Оцінка за тренажер: 5, якщо кожен блок пройдено з першої спроби, інакше 4.
 * Після 3 невдалих спроб у раунді показується розбір і блок проходиться ще раз
 * з новим перемішуванням (оцінка 4).
 */
(function () {
  'use strict';

  var MAX_TRIES = 3;
  var LETTERS = 'АБВГДЕЄЖЗИІКЛМНОП';
  var cfg, state, KEY;

  // ---------- утиліти ----------
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
    (kids || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, r) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function fmtDate(iso) {
    if (!iso) return '';
    var p = iso.split('-');
    return p[2] + '.' + p[1] + '.' + p[0];
  }
  function words(s) { return String(s || '').trim().split(/\s+/).filter(Boolean).length; }
  function isUrl(s) { return /^https?:\/\/[^\s.]+\.[^\s]{2,}/i.test(String(s || '').trim()); }

  // ---------- стан ----------
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* приватний режим */ } }
  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) return s; } catch (e) { }
    return { v: 1, student: { name: '', group: '' }, started: false, step: 0, blocks: {} };
  }
  function bstate(block) {
    var bs = state.blocks[block.id];
    if (!bs) {
      bs = state.blocks[block.id] = {
        attempts: 0, round: 0, roundTries: 0, passed: false, passedAttempt: null, review: false,
        seed: Math.floor(Math.random() * 1e9), layout: {}, ans: {}, open: {}, chk: {}, conf: {}, marks: {}, history: []
      };
      prepareRound(block, bs);
    }
    return bs;
  }
  function autoTasks(block) { return block.tasks.filter(function (t) { return t.type === 'classify' || t.type === 'mcq' || t.type === 'scale'; }); }
  function hasAuto(block) { return autoTasks(block).length > 0; }

  // Для кожного раунду: вибір варіантів, вибірка, порядок пунктів, категорій і варіантів відповіді.
  function prepareRound(block, bs) {
    var r = rng(bs.seed + bs.round * 7919);
    autoTasks(block).forEach(function (t) {
      var items = t.items.map(function (it) {
        return { id: it.id, v: it.variants ? Math.floor(r() * it.variants.length) : null };
      });
      if (t.sample && t.sample < items.length) items = shuffle(items, r).slice(0, t.sample);
      if (!t.fixedOrder) items = shuffle(items, r);
      var lay = { items: items, opts: {} };
      if (t.categories) lay.cats = t.fixedCategories ? t.categories.map(function (c) { return c.id; }) : shuffle(t.categories.map(function (c) { return c.id; }), r);
      if (t.type === 'mcq') t.items.forEach(function (it) { lay.opts[it.id] = shuffle(it.options.map(function (o) { return o.id; }), r); });
      bs.layout[t.id] = lay;
      bs.ans[t.id] = {};
      // пояснення «чому» до шкали зберігаємо між раундами
      if (t.type === 'scale' && bs.open[t.id + '#why'] === undefined) bs.open[t.id + '#why'] = {};
      bs.marks[t.id] = {};
    });
  }
  function resolveItem(t, ref) {
    var it = t.items.filter(function (x) { return x.id === ref.id; })[0];
    if (it.variants) {
      var v = it.variants[ref.v];
      var o = {}; for (var k in it) o[k] = it[k];
      for (var k2 in v) o[k2] = v[k2];
      return o;
    }
    return it;
  }
  function catLabel(t, id) { var c = t.categories.filter(function (x) { return x.id === id; })[0]; return c ? c.label : ''; }
  function letterOf(t, bs, id) { var i = bs.layout[t.id].cats.indexOf(id); return LETTERS[i]; }
  function answerText(t, bs, item, val) {
    if (val === undefined || val === null || val === '') return '—';
    if (t.type === 'classify') return (t.letters ? letterOf(t, bs, val) + '. ' : '') + catLabel(t, val);
    if (t.type === 'mcq') { var o = item.options.filter(function (x) { return x.id === val; })[0]; return o ? o.text : '—'; }
    return String(val);
  }
  function correctText(t, bs, item) {
    if (t.type === 'classify') return answerText(t, bs, item, item.answer);
    if (t.type === 'mcq') return answerText(t, bs, item, item.answer);
    var a = item.accept; return a[0] === a[1] ? String(a[0]) : a[0] + '–' + a[1];
  }
  function isCorrect(t, item, val) {
    if (val === undefined || val === null || val === '') return false;
    if (t.type === 'scale') return val >= item.accept[0] && val <= item.accept[1];
    if (item.acceptAlso && item.acceptAlso.indexOf(val) >= 0) return true;
    return val === item.answer;
  }
  function blockDone(block) { var bs = state.blocks[block.id]; return !!(bs && bs.passed); }
  function allDone() { return cfg.blocks.every(blockDone); }
  function grade() {
    var first = cfg.blocks.every(function (b) { return !hasAuto(b) || state.blocks[b.id].passedAttempt === 1; });
    return first ? 5 : 4;
  }

  // ---------- рендер ----------
  var root;
  function steps() {
    var s = [{ id: 'start', short: 'Старт' }];
    cfg.blocks.forEach(function (b, i) { s.push({ id: b.id, short: b.short || ('Блок ' + (i + 1)), block: b }); });
    s.push({ id: 'report', short: 'Звіт' });
    return s;
  }
  function go(i) { state.step = i; save(); render(); window.scrollTo(0, 0); }

  function render() {
    root.innerHTML = '';
    var st = steps();
    var nav = h('nav', { class: 'stepper', 'aria-label': 'Кроки тренажера' });
    st.forEach(function (s, i) {
      var cls = (i === state.step ? 'cur ' : '') + ((s.block && blockDone(s.block)) || (s.id === 'start' && state.started) ? 'done' : '');
      nav.appendChild(h('button', { class: cls, disabled: i > 0 && !state.started, onclick: function () { go(i); } }, [s.short]));
    });
    root.appendChild(h('header', { class: 'top' }, [h('div', { class: 'wrap' }, [
      h('div', { class: 'top-title', html: '<a href="../">Тренажери</a> · ' + cfg.discipline + ' · <b>Аркуш ' + cfg.number + '. ' + cfg.title + '</b>' }), nav])]));
    var main = h('main', { class: 'wrap' });
    root.appendChild(main);
    var cur = st[state.step] || st[0];
    if (cur.id === 'start') renderStart(main);
    else if (cur.id === 'report') renderReport(main);
    else renderBlock(main, cur.block, state.step);
    root.appendChild(h('footer', {}, ['Відповіді зберігаються лише у вашому браузері на цьому пристрої. Не очищайте дані сайту, доки не здасте PDF.']));
  }

  function renderStart(main) {
    main.appendChild(h('h1', { text: 'Аркуш ' + cfg.number + '. ' + cfg.title }));
    main.appendChild(h('p', { class: 'lead', text: cfg.topic }));
    main.appendChild(h('div', { class: 'card', html: '<h3>Мета</h3><p>' + cfg.goal + '</p>' + (cfg.introHtml || '') }));
    main.appendChild(h('div', { class: 'card', html:
      '<h3>Як працювати</h3><ul>' +
      '<li>Тренажер складається з ' + cfg.blocks.length + ' блоків. Завдання з позначкою <span class="tag auto">автоперевірка</span> перевіряються одразу, <span class="tag open">відкрите</span> заповнюєте самі за чек-листом.</li>' +
      '<li>Блок перевіряється кнопкою внизу. Неправильні відповіді підсвічуються з підказкою; виправляйте, доки все не буде правильно.</li>' +
      '<li><b>Оцінка 5</b>, якщо кожен блок пройдено з першої спроби; <b>оцінка 4</b>, якщо з другої чи пізніше. Після третьої невдалої спроби з’явиться розбір, і блок треба буде пройти ще раз із перемішаними завданнями.</li>' +
      '<li>Наприкінці завантажте PDF-звіт, збережіть його на Google Диск і здайте посилання в Мудл.</li>' +
      (cfg.rulesHtml || '') + '</ul>' }));
    var s = state.student;
    var f = h('div', { class: 'card' }, [h('h3', { text: 'Ваші дані' })]);
    function inp(id, label, val, type, ph) {
      var i = h('input', { type: type || 'text', id: 'st-' + id, value: val || '', placeholder: ph || '', disabled: state.started ? true : null });
      i.addEventListener('input', function () { s[id] = i.value.trim(); save(); });
      return h('div', { class: 'field' }, [h('label', { for: 'st-' + id, text: label }), i]);
    }
    f.appendChild(inp('name', 'Прізвище, ім’я', s.name, 'text', 'Шевченко Тарас'));
    f.appendChild(inp('group', 'Група', s.group, 'text', 'напр. КН-31Ф'));
    f.appendChild(h('p', { class: 'note', text: 'Дата здачі додається до PDF-звіту автоматично.' }));
    var msg = h('div');
    f.appendChild(msg);
    f.appendChild(h('div', { class: 'btns' }, [h('button', { class: 'btn', onclick: function () {
      if (!s.name || s.name.length < 3 || !s.group) { msg.className = 'status warn'; msg.textContent = 'Вкажіть прізвище, ім’я та групу.'; return; }
      state.started = true; go(1);
    } }, [state.started ? 'Продовжити' : 'Почати'])]));
    main.appendChild(f);
  }

  function techTag(t) {
    if (!t.technique) return null;
    return h('a', { class: 'tag tech', href: t.technique.url, target: '_blank', rel: 'noopener', title: 'Про прийом на lab.dnl.net.ua' }, ['Прийом: ' + t.technique.name]);
  }

  function renderBlock(main, block, stepIdx) {
    var bs = bstate(block);
    var locked = bs.passed || bs.review;
    main.appendChild(h('h2', { text: block.title }));
    if (block.lead) main.appendChild(h('p', { class: 'lead', html: block.lead }));
    if (hasAuto(block)) main.appendChild(h('div', { class: 'attempts', text:
      'Спроб: ' + bs.attempts + (bs.passed ? ' · блок пройдено' + (bs.passedAttempt === 1 ? ' з першої спроби' : ' зі спроби № ' + bs.passedAttempt) : '') }));

    block.tasks.forEach(function (t) {
      if (t.type === 'info') { main.appendChild(h('div', { class: t.plain ? '' : 'card', html: t.html })); return; }
      var isOpen = t.type === 'open';
      var card = h('section', { class: 'card task' + (isOpen ? ' open' : ''), 'data-task': t.id });
      card.appendChild(h('div', {}, [h('span', { class: 'tag ' + (isOpen ? 'open' : 'auto'), text: isOpen ? 'відкрите' : 'автоперевірка' }), techTag(t)]));
      card.appendChild(h('h3', { text: t.title }));
      if (t.prompt) card.appendChild(h('div', { class: 'prompt', html: t.prompt }));
      if (t.type === 'classify') renderClassify(card, t, bs, locked);
      else if (t.type === 'mcq') renderMcq(card, t, bs, locked);
      else if (t.type === 'scale') renderScale(card, t, bs, locked);
      else if (isOpen) renderOpen(card, t, bs, bs.passed);
      if (t.after) card.appendChild(h('div', { class: 'note', html: t.after }));
      main.appendChild(card);
    });

    var status = h('div', { id: 'block-status' });
    main.appendChild(status);
    if (bs.passed) {
      status.className = 'status ok';
      status.textContent = hasAuto(block) ? 'Блок пройдено. Усі автоперевірні відповіді правильні, відкриті завдання збережено.' : 'Відкриті завдання збережено.';
    } else if (bs.lastMsg) { status.className = 'status ' + bs.lastMsg.kind; status.textContent = bs.lastMsg.text; }

    if (bs.review) main.appendChild(renderReview(block, bs));

    var btns = h('div', { class: 'btns' });
    if (!bs.passed && !bs.review) btns.appendChild(h('button', { class: 'btn', onclick: function () { check(block); } }, [hasAuto(block) ? 'Перевірити блок' : 'Зберегти блок']));
    if (bs.review) btns.appendChild(h('button', { class: 'btn', onclick: function () { restartRound(block); } }, ['Пройти блок ще раз']));
    if (bs.passed) btns.appendChild(h('button', { class: 'btn', onclick: function () { go(stepIdx + 1); } }, [stepIdx + 1 < steps().length - 1 ? 'Далі →' : 'До звіту →']));
    main.appendChild(btns);
  }

  function itemShell(t, bs, ref, idx) {
    var it = resolveItem(t, ref);
    var mark = bs.marks[t.id][ref.id];
    var box = h('div', { class: 'item' + (mark ? ' ' + mark : ''), 'data-item': ref.id });
    box.appendChild(h('div', { class: 'item-text', html: '<span class="num">' + (idx + 1) + '.</span> ' + it.text }));
    return { box: box, it: it, mark: mark };
  }
  function feedback(box, it, mark, bs) {
    if (mark === 'bad') box.appendChild(h('div', { class: 'fb hint', html: '<b>Підказка:</b> ' + (it.hint || 'Перечитайте умову ще раз.') }));
    if (mark === 'ok' && bs.passed && it.explain) box.appendChild(h('div', { class: 'fb explain', html: it.explain }));
  }
  function setAns(t, bs, id, val) { bs.ans[t.id][id] = val; if (bs.marks[t.id][id]) delete bs.marks[t.id][id]; bs.lastMsg = null; save(); }

  function renderClassify(card, t, bs, locked) {
    var lay = bs.layout[t.id];
    var useSelect = t.display === 'select' || (!t.display && t.categories.length > 5);
    if (t.letters) {
      var lg = h('div', { class: 'legend' });
      lay.cats.forEach(function (cid, i) { lg.appendChild(h('span', { html: '<b>' + LETTERS[i] + '.</b> ' + catLabel(t, cid) })); });
      card.appendChild(lg);
    }
    lay.items.forEach(function (ref, idx) {
      var s = itemShell(t, bs, ref, idx), val = bs.ans[t.id][ref.id];
      if (useSelect) {
        var sel = h('select', { disabled: locked, 'aria-label': 'Відповідь до пункту ' + (idx + 1) }, [h('option', { value: '', text: '— оберіть —' })]);
        lay.cats.forEach(function (cid, i) { sel.appendChild(h('option', { value: cid, text: (t.letters ? LETTERS[i] + '. ' : '') + catLabel(t, cid), selected: val === cid })); });
        sel.addEventListener('change', function () { setAns(t, bs, ref.id, sel.value); s.box.className = 'item'; });
        s.box.appendChild(sel);
      } else {
        var chips = h('div', { class: 'chips' });
        lay.cats.forEach(function (cid, i) {
          chips.appendChild(h('button', { type: 'button', class: 'chip' + (val === cid ? ' sel' : ''), disabled: locked,
            onclick: function () { setAns(t, bs, ref.id, cid); render(); } }, [t.letters ? LETTERS[i] : catLabel(t, cid)]));
        });
        s.box.appendChild(chips);
      }
      feedback(s.box, s.it, s.mark, bs);
      card.appendChild(s.box);
    });
  }
  function renderMcq(card, t, bs, locked) {
    var lay = bs.layout[t.id];
    lay.items.forEach(function (ref, idx) {
      var s = itemShell(t, bs, ref, idx), val = bs.ans[t.id][ref.id];
      var opts = h('div', { class: 'opts' });
      lay.opts[ref.id].forEach(function (oid) {
        var o = s.it.options.filter(function (x) { return x.id === oid; })[0];
        opts.appendChild(h('button', { type: 'button', class: 'chip' + (val === oid ? ' sel' : ''), disabled: locked,
          onclick: function () { setAns(t, bs, ref.id, oid); render(); } }, [o.text]));
      });
      s.box.appendChild(opts);
      feedback(s.box, s.it, s.mark, bs);
      card.appendChild(s.box);
    });
  }
  function renderScale(card, t, bs, locked) {
    var lay = bs.layout[t.id], whyStore = bs.open[t.id + '#why'];
    lay.items.forEach(function (ref, idx) {
      var s = itemShell(t, bs, ref, idx), val = bs.ans[t.id][ref.id];
      var sc = h('div', { class: 'scale' });
      for (var n = t.min || 1; n <= (t.max || 5); n++) (function (n) {
        sc.appendChild(h('button', { type: 'button', class: 'chip' + (val === n ? ' sel' : ''), disabled: locked,
          onclick: function () { setAns(t, bs, ref.id, n); render(); } }, [String(n)]));
      })(n);
      s.box.appendChild(sc);
      if (t.reason) {
        var ta = h('textarea', { placeholder: t.reason, disabled: bs.passed, rows: 2, 'aria-label': 'Чому' });
        ta.value = whyStore[ref.id] || '';
        ta.addEventListener('input', function () { whyStore[ref.id] = ta.value; save(); });
        s.box.appendChild(ta);
      }
      feedback(s.box, s.it, s.mark, bs);
      card.appendChild(s.box);
    });
  }

  function fieldEl(t, bs, f, locked, store) {
    var val = store[f.id] !== undefined ? store[f.id] : '';
    var ctl;
    if (f.kind === 'textarea') { ctl = h('textarea', { placeholder: f.placeholder || '', disabled: locked, rows: f.rows || 3 }); ctl.value = val; }
    else if (f.kind === 'select') {
      ctl = h('select', { disabled: locked }, [h('option', { value: '', text: '— оберіть —' })]);
      f.options.forEach(function (o) { ctl.appendChild(h('option', { value: o, text: o, selected: val === o })); });
    } else ctl = h('input', { type: f.kind === 'url' ? 'url' : f.kind === 'number' ? 'number' : 'text', value: val, placeholder: f.placeholder || (f.kind === 'url' ? 'https://…' : ''), disabled: locked });
    ctl.id = 'f-' + t.id + '-' + f.id;
    ctl.addEventListener(f.kind === 'select' ? 'change' : 'input', function () { store[f.id] = ctl.value; save(); wrap.classList.remove('missing'); });
    var wrap = h('div', { class: 'field' + (f.color ? ' color-' + f.color : ''), 'data-field': f.id }, [
      h('label', { for: ctl.id, html: f.label + (f.optional ? ' <span class="sub">(необов’язково)</span>' : '') + (f.sub ? ' <span class="sub">' + f.sub + '</span>' : '') }), ctl]);
    return wrap;
  }
  function renderOpen(card, t, bs, locked) {
    var store = bs.open[t.id] = bs.open[t.id] || {};
    var cont = card;
    (t.fields || []).forEach(function (f) {
      if (f.group) { cont = h('div', { class: 'row-group' }, [h('div', { class: 'rg-title', text: f.group })]); card.appendChild(cont); return; }
      if (f.endGroup) { cont = card; return; }
      cont.appendChild(fieldEl(t, bs, f, locked, store));
    });
    if (t.checklist) {
      var chk = bs.chk[t.id] = bs.chk[t.id] || [];
      var cl = h('div', { class: 'checklist', 'data-check': t.id }, [h('div', { class: 'cl-title', text: 'Чек-лист: перевірте себе' })]);
      t.checklist.forEach(function (c, i) {
        var cb = h('input', { type: 'checkbox', disabled: locked, checked: !!chk[i] });
        cb.addEventListener('change', function () { chk[i] = cb.checked; save(); cl.classList.remove('missing'); });
        cl.appendChild(h('label', {}, [cb, h('span', { html: c })]));
      });
      card.appendChild(cl);
    }
    if (t.confirm !== false) {
      var cf = h('input', { type: 'checkbox', disabled: locked, checked: !!bs.conf[t.id] });
      var box = h('div', { class: 'confirm', 'data-confirm': t.id }, [h('label', {}, [cf, h('span', { html: t.confirm || 'Підтверджую, що виконав(-ла) завдання самостійно і відповіді відповідають критеріям.' })])]);
      cf.addEventListener('change', function () { bs.conf[t.id] = cf.checked; save(); box.classList.remove('missing'); });
      card.appendChild(box);
    }
  }

  // ---------- перевірка ----------
  function fieldProblem(f, v) {
    v = String(v || '').trim();
    if (!v) return f.optional ? null : 'Заповніть поле.';
    if (f.kind === 'url' && !isUrl(v)) return 'Потрібне посилання, що починається з https://';
    if (f.minLen && v.length < f.minLen) return 'Замало: напишіть хоча б ' + f.minLen + ' символів.';
    if (f.words) { var n = words(v); if (n < f.words[0] || n > f.words[1]) return f.words[0] === f.words[1] ? 'Потрібно ' + f.words[0] + ' слів(о).' : 'Потрібно ' + f.words[0] + '–' + f.words[1] + ' слів.'; }
    if (f.kind === 'number' && f.minNum !== undefined && Number(v) < f.minNum) return 'Значення має бути не менше ' + f.minNum + '.';
    return null;
  }
  function findIncomplete(block, bs) {
    var miss = [];
    block.tasks.forEach(function (t) {
      if (t.type === 'classify' || t.type === 'mcq' || t.type === 'scale') {
        bs.layout[t.id].items.forEach(function (ref) {
          var v = bs.ans[t.id][ref.id];
          if (v === undefined || v === '' || v === null) miss.push({ t: t, item: ref.id });
          if (t.reason && !String(bs.open[t.id + '#why'][ref.id] || '').trim()) miss.push({ t: t, item: ref.id, why: true });
        });
      } else if (t.type === 'open') {
        var store = bs.open[t.id] || {};
        (t.fields || []).forEach(function (f) { if (!f.id) return; var p = fieldProblem(f, store[f.id]); if (p) miss.push({ t: t, field: f.id, msg: p }); });
        if (t.checklist) { var chk = bs.chk[t.id] || []; if (t.checklist.some(function (_, i) { return !chk[i]; })) miss.push({ t: t, checklist: true }); }
        if (t.confirm !== false && !bs.conf[t.id]) miss.push({ t: t, confirm: true });
      }
    });
    return miss;
  }
  function showMissing(miss) {
    miss.forEach(function (m) {
      var card = document.querySelector('[data-task="' + m.t.id + '"]');
      if (!card) return;
      if (m.item) { var b = card.querySelector('[data-item="' + m.item + '"]'); if (b) b.classList.add('missing'); }
      if (m.field) {
        var f = card.querySelector('[data-field="' + m.field + '"]');
        if (f) { f.classList.add('missing'); var e = f.querySelector('.err'); if (!e) { e = h('div', { class: 'err' }); f.appendChild(e); } e.textContent = m.msg; }
      }
      if (m.checklist) card.querySelector('.checklist').classList.add('missing');
      if (m.confirm) card.querySelector('.confirm').classList.add('missing');
    });
    var first = document.querySelector('.missing');
    if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function check(block) {
    var bs = bstate(block);
    var miss = findIncomplete(block, bs);
    var st = document.getElementById('block-status');
    if (miss.length) {
      st.className = 'status warn';
      st.textContent = 'Не все заповнено (' + miss.length + '). Порожні поля й пункти підсвічено жовтим. Спробу не зараховано.';
      showMissing(miss);
      return;
    }
    if (!hasAuto(block)) { bs.passed = true; bs.history.push({ attempt: 0, errors: [] }); save(); render(); return; }

    bs.attempts++; bs.roundTries++;
    var errors = [];
    autoTasks(block).forEach(function (t) {
      bs.layout[t.id].items.forEach(function (ref) {
        var it = resolveItem(t, ref), val = bs.ans[t.id][ref.id];
        var ok = isCorrect(t, it, val);
        bs.marks[t.id][ref.id] = ok ? 'ok' : 'bad';
        if (!ok) errors.push({ task: t.title, item: stripHtml(it.text), given: answerText(t, bs, it, val), correct: correctText(t, bs, it), explain: stripHtml(it.explain || '') });
      });
    });
    bs.history.push({ attempt: bs.attempts, round: bs.round + 1, errors: errors });
    if (!errors.length) {
      bs.passed = true; bs.passedAttempt = bs.attempts; bs.lastMsg = null;
    } else if (bs.roundTries >= MAX_TRIES) {
      bs.review = true;
      bs.lastMsg = { kind: 'bad', text: 'Спроба № ' + bs.attempts + ': помилок ' + errors.length + '. Це третя спроба в раунді, тому нижче розбір із правильними відповідями. Уважно прочитайте його й пройдіть блок ще раз: завдання буде перемішано.' };
    } else {
      bs.lastMsg = { kind: 'bad', text: 'Спроба № ' + bs.attempts + ': помилок ' + errors.length + '. Неправильні пункти підсвічено червоним, під ними підказки. Виправте й перевірте знову (залишилось спроб у раунді: ' + (MAX_TRIES - bs.roundTries) + ').' };
    }
    save(); render();
    var target = document.querySelector('.item.bad') || document.getElementById('block-status');
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function restartRound(block) {
    var bs = bstate(block);
    bs.round++; bs.roundTries = 0; bs.review = false;
    bs.lastMsg = { kind: 'info', text: 'Новий раунд: завдання перемішано. Максимальна оцінка тепер 4.' };
    prepareRound(block, bs); save(); render(); window.scrollTo(0, 0);
  }
  function renderReview(block, bs) {
    var box = h('div', { class: 'review' }, [h('h3', { text: 'Розбір: правильні відповіді' })]);
    autoTasks(block).forEach(function (t) {
      box.appendChild(h('div', { html: '<b>' + t.title + '</b>' }));
      var ol = h('ol');
      bs.layout[t.id].items.forEach(function (ref) {
        var it = resolveItem(t, ref), val = bs.ans[t.id][ref.id], ok = isCorrect(t, it, val);
        ol.appendChild(h('li', { html: it.text + '<br>Ваша відповідь: ' + answerText(t, bs, it, val) + (ok ? ' ✓' : ' ✗') +
          '<br><span class="right">Правильно: ' + correctText(t, bs, it) + '</span>' + (it.explain ? '<br>' + it.explain : '') }));
      });
      box.appendChild(ol);
    });
    return box;
  }
  function stripHtml(s) { var d = document.createElement('div'); d.innerHTML = s; return d.textContent.replace(/\s+/g, ' ').trim(); }

  // ---------- звіт ----------
  function renderReport(main) {
    main.appendChild(h('h2', { text: 'Звіт і здача роботи' }));
    var left = cfg.blocks.filter(function (b) { return !blockDone(b); });
    if (left.length) {
      var ul = h('ul');
      left.forEach(function (b) { ul.appendChild(h('li', {}, [h('a', { href: '#', onclick: function (e) { e.preventDefault(); go(cfg.blocks.indexOf(b) + 1); } }, [b.title])])); });
      main.appendChild(h('div', { class: 'status warn' }, ['Звіт стане доступним, коли всі блоки буде пройдено. Залишилось:', ul]));
      return;
    }
    var s = state.student;
    var g = grade();
    var tbl = h('table', { class: 'sum' }, [h('tr', {}, [h('th', { text: 'Блок' }), h('th', { text: 'Спроб' }), h('th', { text: 'Результат' })])]);
    cfg.blocks.forEach(function (b) {
      var bs = state.blocks[b.id];
      tbl.appendChild(h('tr', {}, [h('td', { text: b.title }), h('td', { text: hasAuto(b) ? String(bs.attempts) : '—' }),
        h('td', { text: !hasAuto(b) ? 'відкриті завдання виконано' : bs.passedAttempt === 1 ? 'з першої спроби' : 'пройдено зі спроби № ' + bs.passedAttempt }) ]));
    });
    main.appendChild(h('div', { class: 'card' }, [
      h('div', { html: '<b>' + escapeHtml(s.name) + '</b>, група ' + escapeHtml(s.group) + ' · ' + fmtDate(today()) }),
      h('div', { style: 'display:flex;gap:16px;align-items:center;margin:12px 0' }, [h('div', { class: 'grade', text: String(g) }),
        h('div', { text: g === 5 ? 'Усі блоки пройдено з першої спроби.' : 'Робота виконана; частину блоків пройдено не з першої спроби.' })]),
      tbl]));
    var msg = h('div');
    main.appendChild(h('div', { class: 'btns' }, [
      h('button', { class: 'btn', id: 'pdf-btn', onclick: function () { makePdf(msg); } }, ['Завантажити PDF']),
      h('button', { class: 'btn ghost', onclick: printReport }, ['Друк / «Зберегти як PDF» (запасний варіант)'])]));
    main.appendChild(msg);
    main.appendChild(h('div', { class: 'card', html:
      '<h3>Як здати роботу</h3><ol class="steps">' +
      '<li>Натисніть <b>«Завантажити PDF»</b>. Файл <i>' + escapeHtml(pdfName()) + '</i> з’явиться в «Завантаженнях».</li>' +
      '<li>Відкрийте <a href="https://drive.google.com" target="_blank" rel="noopener">Google Диск</a> під своїм навчальним обліковим записом і натисніть <span class="kbd">+ Новий</span> → <span class="kbd">Завантажити файл</span>. Оберіть PDF.</li>' +
      '<li>Клацніть правою кнопкою на файлі → <span class="kbd">Поділитися</span> → <span class="kbd">Поділитися</span>. У розділі «Загальний доступ» оберіть <span class="kbd">Усі, хто має посилання</span>, роль <span class="kbd">Читач</span>.</li>' +
      '<li>Натисніть <span class="kbd">Копіювати посилання</span> → <span class="kbd">Готово</span>.</li>' +
      '<li>У Мудл відкрийте завдання <b>«' + escapeHtml(cfg.moodleTask) + '»</b> → <span class="kbd">Додати спробу</span>, вставте посилання в текстове поле → <span class="kbd">Зберегти зміни</span> (і <span class="kbd">Надіслати</span>, якщо є така кнопка).</li>' +
      '<li>Перевірте: відкрийте посилання в режимі інкогніто. Якщо PDF відкривається без входу в акаунт, усе гаразд.</li></ol>' +
      '<p class="note">Викладач може попросити усно пояснити будь-яку вашу відповідь.</p>' }));
  }
  function printReport() {
    var pr = document.getElementById('print-report');
    if (!pr) { pr = h('div', { id: 'print-report' }); document.body.appendChild(pr); }
    pr.innerHTML = window.TrainerReport.html(cfg, state, api);
    window.print();
  }
  function escapeHtml(s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pdfName() {
    var n = (state.student.name || 'student').replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_');
    var g = (state.student.group || '').replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_');
    return 'Аркуш' + String(cfg.number).padStart(2, '0') + '_' + n + (g ? '_' + g : '') + '.pdf';
  }
  function loadScript(src) {
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  }
  function makePdf(msg) {
    var btn = document.getElementById('pdf-btn');
    btn.disabled = true; msg.className = 'status info'; msg.textContent = 'Формую PDF…';
    var base = cfg.sharedPath || '../shared/';
    var p = window.pdfMake && window.pdfMake.vfs ? Promise.resolve() : loadScript(base + 'vendor/pdfmake.min.js').then(function () { return loadScript(base + 'vendor/vfs_fonts.js'); });
    p.then(function () {
      var dd = window.TrainerReport.build(cfg, state, api);
      window.pdfMake.createPdf(dd).download(pdfName(), function () { });
      msg.className = 'status ok'; msg.textContent = 'PDF сформовано. Перевірте папку «Завантаження» і переходьте до кроку 2.';
      state.pdfAt = new Date().toISOString(); save();
    }).catch(function (e) {
      msg.className = 'status bad'; msg.textContent = 'Не вдалося сформувати PDF (' + (e && e.message || 'помилка завантаження') + '). Скористайтеся кнопкою «Друк» і оберіть «Зберегти як PDF».';
      console.error(e);
    }).then(function () { btn.disabled = false; });
  }

  // API для модуля звіту
  var api = {
    today: today, hasAuto: hasAuto, autoTasks: autoTasks, resolveItem: resolveItem, answerText: answerText, correctText: correctText,
    isCorrect: isCorrect, grade: grade, fmtDate: fmtDate, stripHtml: stripHtml, letterOf: letterOf, catLabel: catLabel
  };

  window.Trainer = {
    start: function (c) {
      cfg = c; KEY = 'ctt-trainer-' + c.id;
      state = load();
      root = document.getElementById('app');
      if (state.step > cfg.blocks.length + 1) state.step = 0;
      if (!state.started) state.step = 0;
      render();
    },
    _state: function () { return state; }
  };
})();
