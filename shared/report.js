/*
 * Звіт тренажера: одна модель → PDF (pdfmake, шрифт Roboto з кирилицею) і HTML для друку.
 */
(function () {
  'use strict';

  function model(cfg, state, api) {
    var s = state.student, out = [];
    var g = api.grade();
    out.push({ t: 'title', text: 'Робочий аркуш № ' + cfg.number + '. ' + cfg.title });
    out.push({ t: 'sub', text: 'Дисципліна: ' + cfg.discipline + '. Тема: ' + cfg.topic });
    out.push({ t: 'kv', rows: [
      ['Прізвище, ім’я', s.name], ['Група', s.group],
      ['Дата здачі', api.fmtDate(api.today())], ['Звіт сформовано', new Date().toLocaleString('uk-UA')],
      ['Оцінка', String(g) + (g === 5 ? ' (усі блоки з першої спроби)' : ' (не всі блоки з першої спроби)')]
    ] });
    var rows = [];
    var maxA = 0;
    cfg.blocks.forEach(function (b) {
      var bs = state.blocks[b.id];
      if (api.hasAuto(b)) maxA = Math.max(maxA, bs.attempts);
      rows.push([b.title, api.hasAuto(b) ? String(bs.attempts) : '—',
        !api.hasAuto(b) ? 'відкриті завдання' : bs.passedAttempt === 1 ? 'з першої спроби' : 'зі спроби № ' + bs.passedAttempt]);
    });
    out.push({ t: 'h', text: 'Спроби' });
    out.push({ t: 'table', widths: ['*', 50, 130], head: ['Блок', 'Спроб', 'Пройдено'], rows: rows });
    out.push({ t: 'p', text: 'Найбільша кількість спроб в одному блоці: ' + maxA + '.' });

    cfg.blocks.forEach(function (b) {
      var bs = state.blocks[b.id];
      out.push({ t: 'h', text: b.title });
      b.tasks.forEach(function (t) {
        if (t.type === 'info') return;
        out.push({ t: 'h3', text: t.title + (t.technique ? ' (прийом «' + t.technique.name + '»)' : '') });
        if (t.type === 'open') {
          var store = bs.open[t.id] || {}, kv = [];
          (t.fields || []).forEach(function (f) {
            if (f.group) { kv.push([{ group: f.group }]); return; }
            if (!f.id) return;
            kv.push([api.stripHtml(f.label), String(store[f.id] || '—')]);
          });
          out.push({ t: 'kv', rows: kv, wide: true });
          if (t.checklist) out.push({ t: 'list', title: 'Чек-лист (відмічено студентом):', items: t.checklist.map(function (c, i) { return ((bs.chk[t.id] || [])[i] ? '[так] ' : '[ні] ') + api.stripHtml(c); }) });
          if (t.confirm !== false) out.push({ t: 'p', text: bs.conf[t.id] ? 'Самопідтвердження: так.' : 'Самопідтвердження: ні.' });
          return;
        }
        var lay = bs.layout[t.id], trs = [];
        var why = bs.open[t.id + '#why'] || {};
        lay.items.forEach(function (ref, i) {
          var it = api.resolveItem(t, ref), val = bs.ans[t.id][ref.id];
          var r = [String(i + 1), api.stripHtml(it.text), api.answerText(t, bs, it, val) + (api.isCorrect(t, it, val) ? '' : ' (помилка)')];
          if (t.reason) r.push(String(why[ref.id] || '—'));
          trs.push(r);
        });
        out.push({ t: 'table', widths: t.reason ? [16, '*', 50, 150] : [16, '*', 150], head: t.reason ? ['№', 'Пункт', 'Оцінка', 'Чому'] : ['№', 'Пункт', 'Відповідь'], rows: trs });
      });
    });

    out.push({ t: 'h', text: 'Розбір помилок', page: true });
    var any = false;
    cfg.blocks.forEach(function (b) {
      var bs = state.blocks[b.id];
      if (!api.hasAuto(b)) return;
      var errs = bs.history.filter(function (h) { return h.errors.length; });
      if (!errs.length) { out.push({ t: 'p', text: b.title + ': помилок не було.' }); return; }
      any = true;
      out.push({ t: 'h3', text: b.title });
      errs.forEach(function (hh) {
        out.push({ t: 'p', bold: true, text: 'Спроба № ' + hh.attempt + ' (раунд ' + hh.round + '): помилок ' + hh.errors.length });
        hh.errors.forEach(function (e) {
          out.push({ t: 'err', item: e.task + ': ' + e.item, given: e.given, correct: e.correct, explain: e.explain });
        });
      });
    });
    if (!any) out.push({ t: 'p', text: 'Усі блоки пройдено без помилок.' });
    return out;
  }

  // ---------- pdfmake ----------
  // Перетворює всі URL у тексті на клікабельні посилання PDF.
  var URL_RE = /(https?:\/\/[^\s<>«»"]+[^\s<>«»".,;:!?)\]])/g;
  function safeUri(u) { try { return encodeURI(decodeURI(u)); } catch (e) { return encodeURI(u); } }
  function linkify(t) {
    t = String(t === undefined || t === null ? '' : t);
    if (!URL_RE.test(t)) return t;
    URL_RE.lastIndex = 0;
    var parts = [], last = 0, m;
    while ((m = URL_RE.exec(t))) {
      if (m.index > last) parts.push(t.slice(last, m.index));
      parts.push({ text: m[1], link: safeUri(m[1]), color: '#1f5fd1', decoration: 'underline' });
      last = m.index + m[1].length;
    }
    if (last < t.length) parts.push(t.slice(last));
    return parts;
  }
  function toPdf(m, cfg, state) {
    var content = [];
    m.forEach(function (x) {
      if (x.t === 'title') content.push({ text: x.text, style: 'title' });
      else if (x.t === 'sub') content.push({ text: x.text, style: 'sub' });
      else if (x.t === 'h') content.push({ text: x.text, style: 'h', pageBreak: x.page ? 'before' : undefined });
      else if (x.t === 'h3') content.push({ text: x.text, style: 'h3' });
      else if (x.t === 'p') content.push({ text: linkify(x.text), bold: !!x.bold, margin: [0, 2, 0, 4] });
      else if (x.t === 'list') content.push({ text: x.title, style: 'small', margin: [0, 4, 0, 0] }, { ul: x.items, style: 'small', margin: [0, 0, 0, 4] });
      else if (x.t === 'kv') {
        var body = x.rows.map(function (r) {
          if (r[0] && r[0].group) return [{ text: r[0].group, colSpan: 2, bold: true, fillColor: '#f1f3f7' }, {}];
          return [{ text: r[0], bold: true }, { text: linkify(r[1]) }];
        });
        content.push({ table: { widths: [x.wide ? 170 : 130, '*'], body: body }, layout: 'lightHorizontalLines', margin: [0, 2, 0, 8], fontSize: x.wide ? 9.5 : 10 });
      } else if (x.t === 'table') {
        var b2 = [x.head.map(function (c) { return { text: c, bold: true, fillColor: '#f1f3f7' }; })];
        x.rows.forEach(function (r) { b2.push(r.map(function (c) { return { text: linkify(c), color: /\(помилка\)$/.test(c) ? '#b3261e' : undefined }; })); });
        content.push({ table: { headerRows: 1, widths: x.widths, body: b2 }, layout: 'lightHorizontalLines', fontSize: 9.5, margin: [0, 2, 0, 8] });
      } else if (x.t === 'err') {
        content.push({ stack: [
          { text: x.item, bold: true },
          { text: [{ text: 'Відповідь студента: ', color: '#b3261e' }, x.given] },
          { text: [{ text: 'Правильно: ', color: '#1e7b3c' }, x.correct] },
          x.explain ? { text: x.explain, italics: true, color: '#444' } : ''
        ], fontSize: 9.5, margin: [8, 2, 0, 6] });
      }
    });
    return {
      info: { title: 'Аркуш ' + cfg.number + ' — ' + state.student.name },
      pageSize: 'A4', pageMargins: [40, 40, 40, 50],
      defaultStyle: { font: 'Roboto', fontSize: 10.5, lineHeight: 1.15 },
      footer: function (p, n) { return { text: state.student.name + ' · ' + state.student.group + ' · Аркуш ' + cfg.number + ' · с. ' + p + ' з ' + n, alignment: 'center', fontSize: 8, color: '#777', margin: [0, 20, 0, 0] }; },
      styles: {
        title: { fontSize: 16, bold: true, margin: [0, 0, 0, 2] },
        sub: { fontSize: 10, color: '#555', margin: [0, 0, 0, 10] },
        h: { fontSize: 13, bold: true, color: '#2856c7', margin: [0, 10, 0, 6] },
        h3: { fontSize: 11, bold: true, margin: [0, 8, 0, 3] },
        small: { fontSize: 9.5 }
      },
      content: content
    };
  }

  // ---------- HTML для друку ----------
  function lnk(s) { return esc(s).replace(/(https?:\/\/[^\s<>«»"]+[^\s<>«»".,;:!?)\]])/g, '<a href="$1">$1</a>'); }
  function esc(s) { return String(s === undefined ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function toHtml(m) {
    return m.map(function (x) {
      if (x.t === 'title') return '<h1>' + esc(x.text) + '</h1>';
      if (x.t === 'sub') return '<p class="sub">' + esc(x.text) + '</p>';
      if (x.t === 'h') return '<h2' + (x.page ? ' class="pb"' : '') + '>' + esc(x.text) + '</h2>';
      if (x.t === 'h3') return '<h3>' + esc(x.text) + '</h3>';
      if (x.t === 'p') return '<p>' + (x.bold ? '<b>' + lnk(x.text) + '</b>' : lnk(x.text)) + '</p>';
      if (x.t === 'list') return '<p>' + esc(x.title) + '</p><ul>' + x.items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>';
      if (x.t === 'kv') return '<table>' + x.rows.map(function (r) { return r[0] && r[0].group ? '<tr><th colspan="2">' + esc(r[0].group) + '</th></tr>' : '<tr><th>' + esc(r[0]) + '</th><td>' + lnk(r[1]).replace(/\n/g, '<br>') + '</td></tr>'; }).join('') + '</table>';
      if (x.t === 'table') return '<table><tr>' + x.head.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr>' + x.rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + lnk(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>';
      if (x.t === 'err') return '<div class="err"><b>' + esc(x.item) + '</b><br>Відповідь студента: ' + esc(x.given) + '<br>Правильно: ' + esc(x.correct) + (x.explain ? '<br><i>' + esc(x.explain) + '</i>' : '') + '</div>';
      return '';
    }).join('\n');
  }

  window.TrainerReport = {
    model: model,
    build: function (cfg, state, api) { return toPdf(model(cfg, state, api), cfg, state); },
    html: function (cfg, state, api) { return toHtml(model(cfg, state, api)); }
  };
})();
