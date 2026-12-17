/* Тренування до ПЗ № N «…». Без оцінки. Повний приклад: ../07/data.js, опис типів: README.md (розділ «Тренування»). */
window.PRACTICE = {
  id: 'stat-NN',                       // ключ localStorage: 'ctt-practice-stat-NN' (має бути унікальним)
  title: 'ПЗ № N. Назва теми',
  subtitle: 'Статистика · ПЗ № N',
  intro: 'Що саме тренуємо в цьому занятті.',
  catalogHref: '../',
  sessionSize: 10,
  topics: [
    { id: 't1', title: 'Тема 1', theory: '<p>Коротка теорія: 3–6 речень, без відповідей на завдання.</p>' }
  ],
  tasks: [
    { id: 't1-choice', topic: 't1', type: 'choice', title: 'Вибір', q: 'Питання?',
      hint: 'Підказка без відповіді (показується після першої помилки).',
      explain: 'Докладне пояснення (після правильної відповіді коротко, після другої помилки – у розборі).',
      options: [{ t: 'Правильний', ok: true, why: 'Чому правильний.' }, { t: 'Хибний', why: 'Чому хибний.' }] },
    { id: 't1-multi', topic: 't1', type: 'multi', title: 'Кілька правильних', q: 'Оберіть усі…', hint: '…', explain: '…',
      options: [{ t: 'А', ok: true, why: '…' }, { t: 'Б', ok: true, why: '…' }, { t: 'В', why: '…' }] },
    { id: 't1-classify', topic: 't1', type: 'classify', title: 'Класифікація', q: '…', sample: 4, cats: ['Категорія 1', 'Категорія 2'],
      hint: '…', explain: '…',
      items: [{ t: 'Пункт', c: 0, why: '…', hint: 'підказка до пункту (необов’язково)' }, { v: ['Варіант тексту 1', 'Варіант тексту 2'], c: 1, why: '…' }] },
    { id: 't1-match', topic: 't1', type: 'match', title: 'Співставлення', q: '…', hint: '…', explain: '…',
      pairs: [{ l: 'Ліве 1', r: 'Праве 1', why: '…' }, { l: 'Ліве 2', r: 'Праве 2' }] },
    { id: 't1-order', topic: 't1', type: 'order', title: 'Порядок кроків', q: '…', hint: '…', explain: '…',
      steps: ['Крок 1', 'Крок 2', { t: 'Крок 3', why: 'пояснення кроку' }] },
    { id: 't1-spot', topic: 't1', type: 'spot', title: 'Знайди помилку', hint: '…', explain: '…',
      parts: [{ t: 'Коректне речення.', why: 'чому тут усе гаразд' }, { t: 'Речення з помилкою.', bad: true, why: 'у чому помилка' }] },
    { id: 't1-fill', topic: 't1', type: 'fill', title: 'Пропуски', hint: '…', explain: '…',
      text: 'Текст із пропуском {{0}} і ще одним {{1}}.',
      blanks: [{ opts: ['правильне', 'хибне'], a: 0, why: '…' }, { opts: ['так', 'ні'], a: 0 }] },
    { id: 't1-number', topic: 't1', type: 'number', title: 'Обчисли', hint: '…', explain: '…',
      variants: [  // при кожному повторі – інший приклад
        { q: 'Дані: 1, 2, 3. Знайдіть медіану.', fields: [{ label: 'Медіана', a: 2, tol: 0, why: '…' }] },
        { q: 'Дані: 4, 5, 9. Знайдіть медіану.', fields: [{ label: 'Медіана', a: 5, why: '…' }] }] },
    { id: 't1-case', topic: 't1', type: 'case', title: 'Міні-кейс', scenario: '<p>Опис ситуації або вивід програми.</p>', hint: '…', explain: '…',
      questions: [{ q: 'Питання 1?', hint: '…', options: [{ t: 'Так', ok: true, why: '…' }, { t: 'Ні', why: '…' }] }] },
    { id: 't1-reveal', topic: 't1', type: 'reveal', title: 'Перевір себе', q: 'Відкрите питання?', answer: '<p>Зразок відповіді.</p>' }
  ]
};
