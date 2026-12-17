/*
 * Рушій ТРЕНУВАЛЬНОГО режиму (без оцінки, без PDF, без імені).
 * Спільний для всіх тренувальних тренажерів. Оцінювальний рушій engine.js не використовується і не змінюється.
 *
 * Дані: window.PRACTICE = { id, title, subtitle, intro, links, sessionSize, topics: [...], tasks: [...] }
 * Типи завдань: choice, multi, classify, match, order, spot, fill, number, case, reveal (див. README).
 *
 * Цикл завдання: відповідь → «Перевірити» → помилка: підсвітка + підказка 1-го рівня → друга помилка
 * (або «Не знаю – поясніть»): правильна відповідь і докладне пояснення, чому обране хибне і чому правильне.
 * Завдання, яке довелося пояснювати, повертається наприкінці серії з іншим прикладом (variants).
 */
(function () {
  'use strict';

  var D, KEY, store, app, session;

  var TYPE = {
    choice: 'Вибір відповіді', multi: 'Кілька правильних', classify: 'Класифікація', match: 'Співставлення',
    order: 'Порядок кроків', spot: 'Знайди помилку', fill: 'Заповни пропуски', number: 'Обчисли',
    'case': 'Міні-кейс', reveal: 'Перевір себе'
  };
  var OUT = { first: 'з першої спроби', hint: 'після підказки', shown: 'після пояснення' };

  // ---------- утиліти ----------
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'html') el.innerHTML = attrs[k];
      else if (k === 'text') el.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]);
      else if (k === 'class') el.className = attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function fb(cls, html) { return h('div', { class: 'fb ' + cls, html: html }); }
  function load() { try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) return s; } catch (e) { } return { v: 1, best: {}, lastVar: {}, series: 0 }; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { } }
  function topicOf(id) { for (var i = 0; i < D.topics.length; i++) if (D.topics[i].id === id) return D.topics[i]; return null; }
  function taskById(id) { for (var i = 0; i < D.tasks.length; i++) if (D.tasks[i].id === id) return D.tasks[i]; return null; }
  function weakIds() { return D.tasks.filter(function (t) { return store.best[t.id] === 0; }).map(function (t) { return t.id; }); }
  function num(s) { return parseFloat(String(s).replace(',', '.').replace(/\s/g, '')); }

  // Вибір варіанта: щоразу інший приклад, ніж минулого разу
  function resolve(base) {
    var t = Object.assign({}, base);
    if (base.variants && base.variants.length) {
      var n = base.variants.length, last = store.lastVar[base.id], idx;
      do { idx = Math.floor(Math.random() * n); } while (n > 1 && idx === last);
      store.lastVar[base.id] = idx; save();
      Object.assign(t, base.variants[idx]);
    }
    if (t.items) t.items = t.items.map(function (it) {
      var c = Object.assign({}, it); if (it.v) c.t = pick(it.v); return c;
    });
    return t;
  }

  // ---------- типи завдань ----------
  // Кожен рендер повертає { el, check() -> {complete, ok}, mark(), reveal(), clear(), lock() }

  function chipBtn(html, onclick) { return h('button', { type: 'button', class: 'chip', html: html, onclick: onclick }); }

  function rChoice(t) {
    var opts = t.fixed ? t.options.slice() : shuffle(t.options), sel = null, btns = [];
    var box = h('div', { class: 'opts' });
    var whyBox = h('div');
    opts.forEach(function (o, i) {
      var b = chipBtn(o.t, function () {
        if (b.disabled) return;
        sel = i; btns.forEach(function (x) { x.classList.remove('sel', 'bad'); }); b.classList.add('sel'); api.onchange();
      });
      btns.push(b); box.appendChild(b);
    });
    var api = {
      el: h('div', null, [box, whyBox]), onchange: function () { },
      check: function () { return { complete: sel !== null, ok: sel !== null && !!opts[sel].ok }; },
      mark: function () { if (sel !== null && !opts[sel].ok) btns[sel].classList.add('bad'); },
      clear: function () { btns.forEach(function (x) { x.classList.remove('bad'); }); },
      reveal: function () {
        opts.forEach(function (o, i) { if (o.ok) btns[i].classList.add('right'); });
        if (sel !== null && !opts[sel].ok) {
          btns[sel].classList.add('bad');
          whyBox.appendChild(fb('why bad', '<b>Чому «' + strip(opts[sel].t) + '» – хибно.</b> ' + (opts[sel].why || '')));
        }
        opts.forEach(function (o) { if (o.ok && o.why) whyBox.appendChild(fb('why good', '<b>Чому правильно «' + strip(o.t) + '».</b> ' + o.why)); });
      },
      lock: function () { btns.forEach(function (b) { b.disabled = true; }); }
    };
    return api;
  }
  function strip(s) { var d = document.createElement('div'); d.innerHTML = s; return d.textContent; }

  function rMulti(t) {
    var opts = shuffle(t.options), sel = {}, btns = [];
    var need = opts.filter(function (o) { return o.ok; }).length;
    var box = h('div', { class: 'opts' }), whyBox = h('div');
    opts.forEach(function (o, i) {
      var b = chipBtn('<span class="box"></span>' + o.t, function () {
        if (b.disabled) return;
        sel[i] = !sel[i]; b.classList.toggle('sel', !!sel[i]); b.classList.remove('bad'); api.onchange();
      });
      b.classList.add('multi');
      btns.push(b); box.appendChild(b);
    });
    var api = {
      el: h('div', null, [h('p', { class: 'note', text: 'Оберіть усі правильні варіанти.' }), box, whyBox]), onchange: function () { },
      check: function () {
        var any = false, ok = true;
        opts.forEach(function (o, i) { if (sel[i]) any = true; if (!!sel[i] !== !!o.ok) ok = false; });
        return { complete: any, ok: ok };
      },
      mark: function () {
        var got = 0;
        opts.forEach(function (o, i) { if (sel[i] && !o.ok) btns[i].classList.add('bad'); if (sel[i] && o.ok) got++; });
        api.extraHint = 'Правильних варіантів тут ' + need + '. Ви вже знайшли ' + got + ' з них' +
          (opts.some(function (o, i) { return sel[i] && !o.ok; }) ? ', але серед обраних є хибні (підсвічено).' : '.');
      },
      clear: function () { btns.forEach(function (x) { x.classList.remove('bad'); }); },
      reveal: function () {
        opts.forEach(function (o, i) {
          if (o.ok) { btns[i].classList.add('right'); if (!sel[i]) btns[i].insertAdjacentHTML('beforeend', ' <i class="miss">(пропущено)</i>'); }
          if (sel[i] && !o.ok) btns[i].classList.add('bad');
          if ((sel[i] && !o.ok) || (!sel[i] && o.ok)) if (o.why)
            whyBox.appendChild(fb('why ' + (o.ok ? 'good' : 'bad'), '<b>«' + strip(o.t) + '»</b> – ' + (o.ok ? 'правильний варіант. ' : 'хибний варіант. ') + o.why));
        });
      },
      lock: function () { btns.forEach(function (b) { b.disabled = true; }); }
    };
    return api;
  }

  // classify і match мають однакову логіку: пункт → одна з категорій
  function rClassify(t, asSelect) {
    var items = t.items.slice();
    if (t.sample && t.sample < items.length) items = shuffle(items).slice(0, t.sample);
    else items = shuffle(items);
    var cats = t.cats, sel = {}, rows = [];
    var box = h('div');
    if (!asSelect && t.legend !== false && cats.some(function (c) { return c.length > 28; }))
      box.appendChild(h('div', { class: 'legend', html: cats.map(function (c, i) { return '<span><b>' + 'АБВГДЕЖЗ'[i] + '</b> – ' + c + '</span>'; }).join('') }));
    var useLetters = !asSelect && cats.some(function (c) { return c.length > 28; });
    var rightOrder = asSelect ? shuffle(cats.map(function (c, i) { return i; })) : null;
    items.forEach(function (it, k) {
      var row = h('div', { class: 'item' });
      row.appendChild(h('div', { class: 'item-text', html: '<span class="num">' + (k + 1) + '.</span>' + it.t }));
      var ctl, btns = [];
      if (asSelect) {
        ctl = h('select', { 'aria-label': 'Відповідь до пункту ' + (k + 1) });
        ctl.appendChild(h('option', { value: '', text: '— оберіть —' }));
        rightOrder.forEach(function (ci) { ctl.appendChild(h('option', { value: String(ci), text: strip(cats[ci]) })); });
        ctl.addEventListener('change', function () { sel[k] = ctl.value === '' ? undefined : +ctl.value; row.classList.remove('bad'); api.onchange(); });
      } else {
        ctl = h('div', { class: 'chips' });
        cats.forEach(function (c, ci) {
          var b = chipBtn(useLetters ? 'АБВГДЕЖЗ'[ci] : c, function () {
            if (b.disabled) return;
            sel[k] = ci; btns.forEach(function (x) { x.classList.remove('sel'); }); b.classList.add('sel'); row.classList.remove('bad'); api.onchange();
          });
          if (useLetters) b.title = strip(c);
          btns.push(b); ctl.appendChild(b);
        });
      }
      var fbBox = h('div');
      row.appendChild(ctl); row.appendChild(fbBox);
      rows.push({ row: row, ctl: ctl, btns: btns, fb: fbBox, it: it });
      box.appendChild(row);
    });
    var api = {
      el: box, onchange: function () { },
      check: function () {
        var complete = true, ok = true;
        items.forEach(function (it, k) { if (sel[k] === undefined) complete = false; else if (sel[k] !== it.c) ok = false; });
        return { complete: complete, ok: complete && ok };
      },
      mark: function () {
        var bad = 0;
        rows.forEach(function (r, k) {
          if (sel[k] !== r.it.c) { r.row.classList.add('bad'); bad++; if (r.it.hint) { r.fb.innerHTML = ''; r.fb.appendChild(fb('hint', '💡 ' + r.it.hint)); } }
        });
        api.extraHint = 'Хибних відповідей: ' + bad + ' з ' + rows.length + ' (підсвічено).';
      },
      clear: function () { rows.forEach(function (r) { r.row.classList.remove('bad'); r.fb.innerHTML = ''; }); },
      reveal: function () {
        rows.forEach(function (r, k) {
          r.fb.innerHTML = '';
          var good = sel[k] === r.it.c;
          r.row.classList.add(good ? 'ok' : 'bad');
          if (r.btns[r.it.c]) r.btns[r.it.c].classList.add('right');
          if (!good) r.fb.appendChild(fb('why bad', '<b>Правильно: ' + cats[r.it.c] + '.</b> ' + (r.it.why || '')));
          else if (r.it.why) r.fb.appendChild(fb('why good', r.it.why));
        });
      },
      lock: function () { rows.forEach(function (r) { if (asSelect) r.ctl.disabled = true; r.btns.forEach(function (b) { b.disabled = true; }); }); }
    };
    return api;
  }
  function rMatch(t) {
    // pairs: [{l, r, why}] → пункти classify з категоріями = праві частини
    var cats = t.pairs.map(function (p) { return p.r; });
    return rClassify({ items: t.pairs.map(function (p, i) { return { t: p.l, c: i, why: p.why, hint: p.hint }; }), cats: cats }, true);
  }

  function rOrder(t) {
    var steps = t.steps.map(function (s, i) { return { t: typeof s === 'string' ? s : s.t, why: s.why, i: i }; });
    var cur;
    do { cur = shuffle(steps); } while (steps.length > 2 && cur.every(function (s, k) { return s.i === k; }));
    var list = h('ol', { class: 'order' }), whyBox = h('div'), locked = false;
    function draw() {
      list.innerHTML = '';
      cur.forEach(function (s, k) {
        var up = h('button', { type: 'button', class: 'mv', 'aria-label': 'Вище', text: '↑', onclick: function () { move(k, -1); } });
        var dn = h('button', { type: 'button', class: 'mv', 'aria-label': 'Нижче', text: '↓', onclick: function () { move(k, 1); } });
        if (k === 0 || locked) up.disabled = true;
        if (k === cur.length - 1 || locked) dn.disabled = true;
        var li = h('li', { class: 'item' + (s.mark ? ' ' + s.mark : '') }, [h('span', { class: 'ord-t', html: s.t }), h('span', { class: 'mvs' }, [up, dn])]);
        list.appendChild(li);
      });
    }
    function move(k, d) {
      var j = k + d; if (j < 0 || j >= cur.length) return;
      var x = cur[k]; cur[k] = cur[j]; cur[j] = x;
      cur.forEach(function (s) { s.mark = ''; }); draw(); api.onchange();
    }
    draw();
    var api = {
      el: h('div', null, [h('p', { class: 'note', text: 'Переставляйте кроки стрілками ↑ ↓.' }), list, whyBox]), onchange: function () { },
      check: function () { return { complete: true, ok: cur.every(function (s, k) { return s.i === k; }) }; },
      mark: function () {
        var ok = 0; cur.forEach(function (s, k) { s.mark = s.i === k ? '' : 'bad'; if (s.i === k) ok++; }); draw();
        api.extraHint = 'На своєму місці ' + ok + ' з ' + cur.length + ' кроків. Кроки не на місці підсвічено.';
      },
      clear: function () { cur.forEach(function (s) { s.mark = ''; }); draw(); },
      reveal: function () {
        locked = true; cur.forEach(function (s, k) { s.mark = s.i === k ? 'ok' : 'bad'; }); draw();
        whyBox.appendChild(fb('why good', '<b>Правильний порядок:</b><ol class="right-order">' +
          steps.map(function (s) { return '<li>' + s.t + (s.why ? '<div class="note">' + s.why + '</div>' : '') + '</li>'; }).join('') + '</ol>'));
      },
      lock: function () { locked = true; draw(); }
    };
    return api;
  }

  function rSpot(t) {
    var parts = t.parts.map(function (p) { return typeof p === 'string' ? { t: p, plain: true } : p; });
    var need = parts.filter(function (p) { return p.bad; }).length, sel = {}, spans = [];
    var para = h('div', { class: 'spot-text' }), whyBox = h('div');
    parts.forEach(function (p, i) {
      if (p.plain) { para.appendChild(h('span', { html: p.t + ' ' })); return; }
      var s = h('button', { type: 'button', class: 'frag', html: p.t, onclick: function () {
        if (s.disabled) return; sel[i] = !sel[i]; s.classList.toggle('sel', !!sel[i]); s.classList.remove('bad'); api.onchange();
      } });
      spans[i] = s; para.appendChild(s); para.appendChild(document.createTextNode(' '));
    });
    var api = {
      el: h('div', null, [h('p', { class: 'note', text: 'Натисніть на фрагмент' + (need > 1 ? 'и' : '') + ' з помилкою' + (need > 1 ? ' (їх ' + need + ')' : '') + '.' }), para, whyBox]),
      onchange: function () { },
      check: function () {
        var any = false, ok = true;
        parts.forEach(function (p, i) { if (p.plain) return; if (sel[i]) any = true; if (!!sel[i] !== !!p.bad) ok = false; });
        return { complete: any, ok: ok };
      },
      mark: function () {
        var got = 0, wrong = 0;
        parts.forEach(function (p, i) { if (p.plain) return; if (sel[i] && !p.bad) { spans[i].classList.add('bad'); wrong++; } if (sel[i] && p.bad) got++; });
        api.extraHint = 'Помилок у тексті: ' + need + '. Знайдено: ' + got + (wrong ? '; ще ' + wrong + ' обраних фрагментів помилки не містять (підсвічено).' : '.');
      },
      clear: function () { spans.forEach(function (s) { if (s) s.classList.remove('bad'); }); },
      reveal: function () {
        parts.forEach(function (p, i) {
          if (p.plain) return;
          if (p.bad) spans[i].classList.add('flaw');
          if (sel[i] && !p.bad) spans[i].classList.add('bad');
          if (p.bad) whyBox.appendChild(fb('why bad', '<b>Помилка: «' + strip(p.t) + '».</b> ' + (p.why || '')));
          else if (sel[i]) whyBox.appendChild(fb('why good', '<b>«' + strip(p.t) + '»</b> – тут помилки немає. ' + (p.why || '')));
        });
      },
      lock: function () { spans.forEach(function (s) { if (s) s.disabled = true; }); }
    };
    return api;
  }

  function rFill(t) {
    var sels = [], whyBox = h('div');
    var para = h('div', { class: 'fill-text' });
    var chunks = t.text.split(/\{\{(\d+)\}\}/);
    chunks.forEach(function (c, i) {
      if (i % 2 === 0) { if (c) para.appendChild(h('span', { html: c })); return; }
      var b = t.blanks[+c], s = h('select', { class: 'blank', 'aria-label': 'Пропуск ' + (+c + 1) });
      s.appendChild(h('option', { value: '', text: '…' }));
      shuffle(b.opts.map(function (o, k) { return k; })).forEach(function (k) { s.appendChild(h('option', { value: String(k), text: b.opts[k] })); });
      s.addEventListener('change', function () { s.classList.remove('bad'); api.onchange(); });
      sels[+c] = s; para.appendChild(s);
    });
    var api = {
      el: h('div', null, [para, whyBox]), onchange: function () { },
      check: function () {
        var complete = true, ok = true;
        t.blanks.forEach(function (b, k) { var v = sels[k].value; if (v === '') complete = false; else if (+v !== b.a) ok = false; });
        return { complete: complete, ok: complete && ok };
      },
      mark: function () { t.blanks.forEach(function (b, k) { if (+sels[k].value !== b.a) sels[k].classList.add('bad'); }); },
      clear: function () { sels.forEach(function (s) { s.classList.remove('bad'); }); },
      reveal: function () {
        t.blanks.forEach(function (b, k) {
          var good = +sels[k].value === b.a;
          sels[k].classList.add(good ? 'right' : 'bad');
          if (!good) whyBox.appendChild(fb('why bad', '<b>Пропуск ' + (k + 1) + ': правильно «' + b.opts[b.a] + '»' +
            (sels[k].value !== '' ? ', а не «' + b.opts[+sels[k].value] + '»' : '') + '.</b> ' + (b.why || '')));
        });
      },
      lock: function () { sels.forEach(function (s) { s.disabled = true; }); }
    };
    return api;
  }

  function rNumber(t) {
    var rows = [], whyBox = h('div'), box = h('div');
    t.fields.forEach(function (f, k) {
      var inp = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off' });
      inp.addEventListener('input', function () { row.classList.remove('bad'); api.onchange(); });
      var row = h('div', { class: 'item num-row' }, [h('label', { html: f.label }), inp]);
      rows.push({ row: row, inp: inp, f: f }); box.appendChild(row);
    });
    function good(r) { var v = num(r.inp.value); return !isNaN(v) && Math.abs(v - r.f.a) <= (r.f.tol || 0) + 1e-9; }
    var api = {
      el: h('div', null, [box, h('p', { class: 'note', text: 'Дробові числа можна писати з комою або крапкою.' }), whyBox]), onchange: function () { },
      check: function () {
        var complete = rows.every(function (r) { return r.inp.value.trim() !== '' && !isNaN(num(r.inp.value)); });
        return { complete: complete, ok: complete && rows.every(good) };
      },
      mark: function () { rows.forEach(function (r) { if (!good(r)) r.row.classList.add('bad'); }); },
      clear: function () { rows.forEach(function (r) { r.row.classList.remove('bad'); }); },
      reveal: function () {
        rows.forEach(function (r) {
          var g = good(r); r.row.classList.add(g ? 'ok' : 'bad');
          if (!g) whyBox.appendChild(fb('why bad', '<b>' + strip(r.f.label) + ' = ' + String(r.f.a).replace('.', ',') + '.</b> ' + (r.f.why || '')));
        });
      },
      lock: function () { rows.forEach(function (r) { r.inp.disabled = true; }); }
    };
    return api;
  }

  function rCase(t) {
    var subs = t.questions.map(function (q, k) {
      var r = rChoice(q);
      var wrap = h('div', { class: 'item case-q' }, [h('div', { class: 'item-text', html: '<span class="num">' + (k + 1) + '.</span>' + q.q }), r.el]);
      return { r: r, wrap: wrap, q: q };
    });
    var box = h('div', null, subs.map(function (s) { return s.wrap; }));
    var api = {
      el: box, onchange: function () { },
      check: function () {
        var c = subs.map(function (s) { return s.r.check(); });
        return { complete: c.every(function (x) { return x.complete; }), ok: c.every(function (x) { return x.ok; }) };
      },
      mark: function () {
        var bad = 0;
        subs.forEach(function (s) {
          var c = s.r.check(); s.r.mark();
          if (!c.ok) { bad++; s.wrap.classList.add('bad'); if (s.q.hint && !s.wrap.querySelector('.fb.hint')) s.wrap.appendChild(fb('hint', '💡 ' + s.q.hint)); }
        });
        api.extraHint = 'Хибних відповідей: ' + bad + ' з ' + subs.length + '.';
      },
      clear: function () { subs.forEach(function (s) { s.r.clear(); s.wrap.classList.remove('bad'); var x = s.wrap.querySelector('.fb.hint'); if (x) x.remove(); }); },
      reveal: function () {
        subs.forEach(function (s) {
          var x = s.wrap.querySelector('.fb.hint'); if (x) x.remove();
          s.wrap.classList.remove('bad'); s.wrap.classList.add(s.r.check().ok ? 'ok' : 'bad'); s.r.reveal();
        });
      },
      lock: function () { subs.forEach(function (s) { s.r.lock(); }); }
    };
    subs.forEach(function (s) { s.r.onchange = function () { s.wrap.classList.remove('bad'); api.onchange(); }; });
    return api;
  }

  var RENDER = { choice: rChoice, multi: rMulti, classify: function (t) { return rClassify(t, false); }, match: rMatch,
    order: rOrder, spot: rSpot, fill: rFill, number: rNumber, 'case': rCase };

  // ---------- оболонка сторінки ----------
  function shell() {
    document.title = 'Тренування · ' + D.title;
    app.innerHTML = '';
    var links = [h('a', { href: D.catalogHref || '../', text: '← Усі тренування' })];
    (D.links || []).forEach(function (l) { links.push(document.createTextNode(' · ')); links.push(h('a', { href: l.href, target: '_blank', rel: 'noopener', text: l.text })); });
    app.appendChild(h('header', { class: 'top' }, [h('div', { class: 'wrap' }, [
      h('div', { class: 'top-title', html: '<b>Тренування без оцінки</b> · ' + D.subtitle }),
      h('div', { class: 'top-links' }, links)
    ])]));
    var main = h('main', { class: 'wrap' });
    app.appendChild(main);
    window.scrollTo(0, 0);
    return main;
  }

  function topicProgress(tp) {
    var ts = D.tasks.filter(function (t) { return t.topic === tp.id; });
    var done = ts.filter(function (t) { return store.best[t.id] === 1; }).length;
    return { done: done, total: ts.length };
  }

  function home() {
    var main = shell();
    main.appendChild(h('h1', { text: D.title }));
    if (D.intro) main.appendChild(h('p', { class: 'lead', html: D.intro }));
    main.appendChild(h('div', { class: 'card', html: '<h3>Як це працює</h3><ul class="how">' +
      '<li>Це тренування, а не контроль: оцінки немає, спроби необмежені, нічого не надсилається.</li>' +
      '<li>Помилилися – побачите підказку й зможете виправити. Після другої помилки (або кнопки «Не знаю») – докладне пояснення.</li>' +
      '<li>Завдання, яке довелося пояснювати, повернеться наприкінці серії з іншим прикладом.</li>' +
      '<li>Прогрес і слабкі місця зберігаються лише у вашому браузері.</li></ul>' }));

    var all = D.tasks.length, mastered = D.tasks.filter(function (t) { return store.best[t.id] === 1; }).length;
    main.appendChild(h('div', { class: 'card' }, [
      h('h3', { text: 'Загальний прогрес' }),
      bar(mastered, all), h('div', { class: 'note', text: 'Засвоєно (останній раз – з першої спроби): ' + mastered + ' з ' + all + ' завдань.' })
    ]));

    main.appendChild(h('h2', { text: 'Теми' }));
    main.appendChild(h('p', { class: 'note', text: 'Позначте теми для серії або залиште всі. Розгорніть «Коротко про тему», щоб повторити теорію.' }));
    var checks = [];
    D.topics.forEach(function (tp) {
      var pr = topicProgress(tp);
      var cb = h('input', { type: 'checkbox' }); cb.checked = true; checks.push({ cb: cb, tp: tp });
      var card = h('div', { class: 'card topic' }, [
        h('label', { class: 'topic-head' }, [cb, h('span', { html: '<b>' + tp.title + '</b> <span class="note">· ' + pr.total + ' завд.</span>' })]),
        bar(pr.done, pr.total)
      ]);
      if (tp.theory) card.appendChild(h('details', { class: 'ref' }, [h('summary', { text: 'Коротко про тему' }), h('div', { class: 'theory', html: tp.theory })]));
      main.appendChild(card);
    });

    var size = D.sessionSize || 10;
    var weak = weakIds();
    var msg = h('div');
    var btns = h('div', { class: 'btns' }, [
      h('button', { class: 'btn', type: 'button', text: 'Почати серію (' + size + ' завдань)', onclick: function () {
        var tps = checks.filter(function (c) { return c.cb.checked; }).map(function (c) { return c.tp.id; });
        if (!tps.length) { msg.innerHTML = '<div class="status warn">Позначте хоча б одну тему.</div>'; return; }
        start(D.tasks.filter(function (t) { return tps.indexOf(t.topic) >= 0; }), size, 'Серія');
      } })
    ]);
    if (weak.length) btns.appendChild(h('button', { class: 'btn secondary', type: 'button', text: 'Повторити слабкі місця (' + weak.length + ')', onclick: function () {
      start(weak.map(taskById), weak.length, 'Слабкі місця');
    } }));
    var reset = h('button', { class: 'btn ghost', type: 'button', text: 'Скинути прогрес', onclick: function () {
      if (reset.dataset.sure) { store = { v: 1, best: {}, lastVar: {}, series: 0 }; save(); home(); return; }
      reset.dataset.sure = '1'; reset.textContent = 'Точно скинути? Натисніть ще раз';
    } });
    btns.appendChild(reset);
    main.appendChild(btns); main.appendChild(msg);
    main.appendChild(h('footer', { text: 'Тренування не оцінюється. Відповіді зберігаються лише у вашому браузері.' }));
  }

  function bar(a, b) {
    var p = b ? Math.round(a / b * 100) : 0;
    return h('div', { class: 'pbar', role: 'progressbar', 'aria-valuenow': String(p), 'aria-valuemin': '0', 'aria-valuemax': '100' }, [h('span', { style: 'width:' + p + '%' })]);
  }

  // Набір серії: перемішати й чергувати типи, щоб завдання йшли різноманітно
  function start(pool, size, label) {
    var byType = {};
    shuffle(pool).forEach(function (t) { (byType[t.type] = byType[t.type] || []).push(t); });
    var types = shuffle(Object.keys(byType)), out = [];
    while (out.length < Math.min(size, pool.length)) {
      types.forEach(function (ty) { if (byType[ty].length && out.length < size) out.push(byType[ty].shift()); });
    }
    store.series++; save();
    session = { label: label, queue: out.map(function (t) { return { id: t.id }; }), i: 0, results: [], repeated: {} };
    next();
  }

  function next() {
    if (session.i >= session.queue.length) return summary();
    var q = session.queue[session.i];
    runTask(resolve(taskById(q.id)), q.repeat);
  }

  function runTask(t, isRepeat) {
    window.Practice.current = t; // поточне завдання (для автотестів)
    var main = shell();
    var total = session.queue.length, n = session.i + 1;
    var dots = h('div', { class: 'dots' }, session.queue.map(function (q, k) {
      var r = session.results[k];
      return h('span', { class: 'dot ' + (r ? r.out : (k === session.i ? 'cur' : '')), title: r ? OUT[r.out] : '' });
    }));
    main.appendChild(h('div', { class: 'progress' }, [
      h('div', { class: 'note', html: '<b>' + session.label + ':</b> завдання ' + n + ' з ' + total + (isRepeat ? ' · <span class="again">повторення з новим прикладом</span>' : '') }),
      bar(session.i, total), dots
    ]));

    var tp = topicOf(t.topic) || {};
    var card = h('div', { class: 'card task practice' });
    var tags = '<span class="tag auto">' + TYPE[t.type] + '</span><span class="tag topic">' + (tp.title || '') + '</span>';
    if (t.technique) tags += '<a class="tag tech" href="' + t.technique.url + '" target="_blank" rel="noopener">Прийом: ' + t.technique.name + '</a>';
    card.appendChild(h('div', { html: tags }));
    if (t.title) card.appendChild(h('h3', { html: t.title }));
    if (t.scenario) card.appendChild(h('div', { class: 'scenario', html: t.scenario }));
    if (t.q) card.appendChild(h('div', { class: 'prompt', html: t.q }));
    main.appendChild(card);

    var feedback = h('div', { 'aria-live': 'polite' });
    var btns = h('div', { class: 'btns' });
    var attempts = 0, hinted = false, finished = false;

    function finish(out) {
      finished = true;
      session.results[session.i] = { id: t.id, out: out };
      store.best[t.id] = out === 'first' ? 1 : 0; save();
      if (out === 'shown' && !isRepeat && !session.repeated[t.id] && taskById(t.id).variants) {
        session.repeated[t.id] = true; session.queue.push({ id: t.id, repeat: true });
      }
      btns.innerHTML = '';
      btns.appendChild(h('button', { class: 'btn', type: 'button', text: session.i + 1 < session.queue.length ? 'Далі →' : 'Підсумок серії', onclick: function () { session.i++; next(); } }));
      var nb = btns.querySelector('button'); if (nb) nb.focus();
    }

    // Самоперевірка: питання → показати відповідь → «знав / не знав»
    if (t.type === 'reveal') {
      var ans = h('div', { class: 'card answer', html: '<h3>Відповідь</h3>' + t.answer + (t.explain ? '<div class="fb explain">' + t.explain + '</div>' : '') });
      ans.style.display = 'none';
      card.appendChild(h('p', { class: 'note', text: 'Сформулюйте відповідь подумки або запишіть на папері, потім звірте.' }));
      card.appendChild(ans);
      btns.appendChild(h('button', { class: 'btn', type: 'button', text: 'Показати відповідь', onclick: function () {
        ans.style.display = ''; btns.innerHTML = '';
        btns.appendChild(h('span', { class: 'note', text: 'Чи збіглася ваша відповідь по суті?' }));
        btns.appendChild(h('button', { class: 'btn secondary', type: 'button', text: '✓ Так, я знав(ла)', onclick: function () { finish('first'); } }));
        btns.appendChild(h('button', { class: 'btn ghost', type: 'button', text: 'Ні, треба повторити', onclick: function () {
          feedback.innerHTML = '<div class="status info">Додано до слабких місць. Повторіть теорію в «Коротко про тему».</div>'; finish('shown');
        } }));
      } }));
      main.appendChild(feedback); main.appendChild(btns); addTheory(main, tp);
      return;
    }

    var ui = RENDER[t.type](t);
    card.appendChild(ui.el);
    ui.onchange = function () { if (!finished) feedback.innerHTML = ''; ui.clear(); };

    function showHint() {
      hinted = true;
      feedback.innerHTML = '';
      feedback.appendChild(h('div', { class: 'status warn', html: '<b>Не зовсім.</b> ' + (ui.extraHint || '') +
        (t.hint ? '<div class="hint-1">💡 <b>Підказка:</b> ' + t.hint + '</div>' : '') + '<div class="note">Виправте відповідь і перевірте ще раз.</div>' }));
    }
    function explainAll() {
      ui.reveal(); ui.lock();
      feedback.innerHTML = '';
      feedback.appendChild(h('div', { class: 'status bad', html: '<b>Розбір.</b> Правильні відповіді позначено зеленим, хибні – червоним.' }));
      if (t.explain) feedback.appendChild(h('div', { class: 'card explain-card', html: '<h3>Чому так</h3>' + t.explain }));
      finish('shown');
    }

    var checkBtn = h('button', { class: 'btn', type: 'button', text: 'Перевірити', onclick: function () {
      var r = ui.check();
      if (!r.complete) { feedback.innerHTML = '<div class="status info">Спершу дайте відповідь' + (t.type === 'classify' || t.type === 'match' || t.type === 'fill' || t.type === 'case' || t.type === 'number' ? ' на всі пункти' : '') + '.</div>'; return; }
      attempts++;
      if (r.ok) {
        ui.lock();
        var out = attempts === 1 && !hinted ? 'first' : 'hint';
        feedback.innerHTML = '';
        feedback.appendChild(h('div', { class: 'status ok', html: out === 'first' ? '✓ Правильно з першої спроби!' : '✓ Правильно! Ви виправили відповідь.' }));
        if (t.explain) feedback.appendChild(h('div', { class: 'card explain-card ok', html: '<h3>Коротко чому</h3>' + t.explain }));
        finish(out);
        return;
      }
      ui.mark();
      if (attempts === 1) showHint();
      else explainAll();
    } });
    var hintBtn = h('button', { class: 'btn secondary', type: 'button', text: 'Підказка', onclick: function () {
      hinted = true;
      feedback.innerHTML = '<div class="status warn">💡 <b>Підказка:</b> ' + (t.hint || 'Перечитайте «Коротко про тему» нижче.') + '</div>';
    } });
    var dunnoBtn = h('button', { class: 'btn ghost', type: 'button', text: 'Не знаю – поясніть', onclick: explainAll });
    btns.appendChild(checkBtn); btns.appendChild(hintBtn); btns.appendChild(dunnoBtn);
    main.appendChild(feedback); main.appendChild(btns);
    addTheory(main, tp);
  }

  function addTheory(main, tp) {
    if (tp && tp.theory) main.appendChild(h('details', { class: 'ref' }, [h('summary', { text: 'Коротко про тему: ' + tp.title }), h('div', { class: 'theory', html: tp.theory })]));
  }

  function summary() {
    var main = shell();
    var c = { first: 0, hint: 0, shown: 0 };
    session.results.forEach(function (r) { c[r.out]++; });
    main.appendChild(h('h1', { text: 'Підсумок: ' + session.label.toLowerCase() }));
    main.appendChild(h('div', { class: 'card' }, [
      h('table', { class: 'sum', html: '<tr><th>Результат</th><th>Завдань</th></tr>' +
        '<tr><td><span class="dot first"></span> З першої спроби</td><td>' + c.first + '</td></tr>' +
        '<tr><td><span class="dot hint"></span> Після підказки</td><td>' + c.hint + '</td></tr>' +
        '<tr><td><span class="dot shown"></span> Після пояснення</td><td>' + c.shown + '</td></tr>' }),
      h('p', { class: 'note', text: 'Це не оцінка, а карта того, що вже вийшло, а що варто повторити.' })
    ]));
    // слабкі теми
    var weakTopics = {};
    session.results.forEach(function (r) { if (r.out !== 'first') { var tp = taskById(r.id).topic; weakTopics[tp] = (weakTopics[tp] || 0) + 1; } });
    var wt = Object.keys(weakTopics);
    if (wt.length) {
      main.appendChild(h('div', { class: 'card', html: '<h3>Що повторити</h3><ul>' + wt.map(function (id) {
        var tp = topicOf(id); return '<li><b>' + tp.title + '</b>: ' + weakTopics[id] + ' завд. не з першої спроби</li>'; }).join('') +
        '</ul><p class="note">Теорію до кожної теми можна розгорнути на стартовій сторінці.</p>' }));
    } else main.appendChild(h('div', { class: 'status ok', text: 'Усе з першої спроби. Чудово! Спробуйте серію з іншими темами або нову серію з новими прикладами.' }));

    var weak = weakIds();
    var btns = h('div', { class: 'btns' }, [
      h('button', { class: 'btn', type: 'button', text: 'Ще одна серія (нові приклади)', onclick: function () { start(D.tasks, D.sessionSize || 10, 'Серія'); } })
    ]);
    if (weak.length) btns.appendChild(h('button', { class: 'btn secondary', type: 'button', text: 'Повторити слабкі місця (' + weak.length + ')', onclick: function () { start(weak.map(taskById), weak.length, 'Слабкі місця'); } }));
    btns.appendChild(h('button', { class: 'btn ghost', type: 'button', text: 'До вибору тем', onclick: home }));
    main.appendChild(btns);
  }

  window.Practice = {
    start: function (data) {
      D = data; KEY = 'ctt-practice-' + (data.key || data.id);
      app = document.getElementById('app');
      store = load();
      home();
    },
    // для перевірки даних у консолі: Practice.lint()
    lint: function () {
      var errs = [], ids = {};
      D.tasks.forEach(function (t) {
        if (ids[t.id]) errs.push('дубль id ' + t.id); ids[t.id] = 1;
        if (!topicOf(t.topic)) errs.push(t.id + ': немає теми ' + t.topic);
        if (!TYPE[t.type]) errs.push(t.id + ': невідомий тип ' + t.type);
        var vs = t.variants ? t.variants.map(function (v) { return Object.assign({}, t, v); }) : [t];
        vs.forEach(function (x) {
          if ((x.type === 'choice') && !(x.options || []).some(function (o) { return o.ok; })) errs.push(t.id + ': немає правильного варіанта');
          if (x.type === 'case') x.questions.forEach(function (q, i) { if (!q.options.some(function (o) { return o.ok; })) errs.push(t.id + ': питання ' + i + ' без правильного'); });
          if (x.type === 'fill') { var m = x.text.match(/\{\{\d+\}\}/g) || []; if (m.length !== x.blanks.length) errs.push(t.id + ': пропусків ' + m.length + ' ≠ blanks ' + x.blanks.length); }
          if (x.type === 'classify') x.items.forEach(function (it) { if (x.cats[it.c] === undefined) errs.push(t.id + ': пункт без категорії'); });
        });
      });
      return errs;
    }
  };
})();
