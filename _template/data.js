/* Шаблон тренажера. Скопіюйте папку _template у NN/ і заповніть. Повний приклад: 07/data.js */
/* Для дошок і карт у завданнях використовуйте FigJam (https://www.figma.com/figjam/), не Miro. */
window.TRAINER = {
  id: 'NN', number: 0, title: 'Назва заняття',
  discipline: 'Креативне та критичне мислення',
  topic: 'Тема за планом', goal: 'Мета заняття',
  moodleTask: 'Практичне заняття NN. Назва',
  blocks: [
    { id: 'b1', title: 'Блок 1. Назва', lead: 'Короткий опис', tasks: [
      { type: 'classify', id: 'c1', title: 'Розкладіть', categories: [{ id: 'a', label: 'А' }, { id: 'b', label: 'Б' }],
        items: [{ id: 'i1', text: 'Пункт', answer: 'a', hint: 'Підказка без відповіді', explain: 'Пояснення з відповіддю' }] },
      { type: 'open', id: 'o1', title: 'Відкрите завдання',
        fields: [{ id: 'f1', kind: 'textarea', label: 'Ваша відповідь', minLen: 40 }],
        checklist: ['Критерій 1'] }
    ] }
  ]
};
