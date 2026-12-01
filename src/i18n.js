// Hujjat va slaydlardagi tayyor yozuvlarni tanlangan tilga o'girish (uz — asl, uzc — kirill, ru, en)

// O'zbek lotin → kirill
export function toCyr(s) {
  const map = [["O‘", "Ў"], ["o‘", "ў"], ["G‘", "Ғ"], ["g‘", "ғ"], ["O'", "Ў"], ["o'", "ў"], ["G'", "Ғ"], ["g'", "ғ"], ["O`", "Ў"], ["o`", "ў"], ["G`", "Ғ"], ["g`", "ғ"],
    ["Sh", "Ш"], ["SH", "Ш"], ["sh", "ш"], ["Ch", "Ч"], ["CH", "Ч"], ["ch", "ч"], ["Yo", "Ё"], ["YO", "Ё"], ["yo", "ё"], ["Yu", "Ю"], ["YU", "Ю"], ["yu", "ю"], ["Ya", "Я"], ["YA", "Я"], ["ya", "я"],
    ["’", "ъ"]];
  const one = { a: "а", b: "б", d: "д", e: "е", f: "ф", g: "г", h: "ҳ", i: "и", j: "ж", k: "к", l: "л", m: "м", n: "н", o: "о", p: "п", q: "қ", r: "р", s: "с", t: "т", u: "у", v: "в", x: "х", y: "й", z: "з" };
  let out = "", i = 0;
  const str = String(s);
  while (i < str.length) {
    const two = map.find(([l]) => str.startsWith(l, i));
    if (two) { out += two[1]; i += two[0].length; continue; }
    const ch = str[i], low = ch.toLowerCase();
    if (one[low]) {
      // so'z boshidagi "e" — "э"
      const c = low === "e" && (i === 0 || /[\s«"(\-—]/.test(str[i - 1])) ? "э" : one[low];
      out += ch === low ? c : c.toUpperCase();
    } else out += ch;
    i++;
  }
  return out;
}

const D = {
  // test
  "TEST": ["ТЕСТ", "TEST"], "VARIANT": ["ВАРИАНТ", "VERSION"], "ta savol": ["вопросов", "questions"],
  "Ko‘rsatma: har bir savolga bitta to‘g‘ri javobni belgilang.": ["Инструкция: в каждом вопросе отметьте один правильный ответ.", "Instructions: choose one correct answer for each question."],
  "F.I.Sh": ["Ф.И.О.", "Name"], "Sinf/guruh": ["Класс/группа", "Class"], "Sinf": ["Класс", "Class"], "Sana": ["Дата", "Date"], "Variant": ["Вариант", "Version"],
  "JAVOBLAR VARAQASI": ["БЛАНК ОТВЕТОВ", "ANSWER SHEET"],
  "To‘g‘ri javob harfini ○ ichida bo‘yab qo‘ying: ●": ["Закрасьте кружок с правильным ответом: ●", "Fill in the circle of the correct answer: ●"],
  "To‘g‘ri javoblar": ["Правильных ответов", "Correct answers"], "Baho": ["Оценка", "Grade"], "O‘qituvchi imzosi": ["Подпись учителя", "Teacher's signature"],
  "O‘QITUVCHI UCHUN: JAVOBLAR KALITI": ["ДЛЯ УЧИТЕЛЯ: КЛЮЧ ОТВЕТОВ", "FOR THE TEACHER: ANSWER KEY"], "variant": ["вариант", "version"],
  "Baholash mezoni:": ["Критерии оценивания:", "Grading scale:"], "Foiz": ["Процент", "Percent"],
  "«5» a’lo": ["«5» отлично", "A (excellent)"], "«4» yaxshi": ["«4» хорошо", "B (good)"], "«3» qoniqarli": ["«3» удовлетворительно", "C (satisfactory)"], "«2» qoniqarsiz": ["«2» неудовлетворительно", "F (fail)"],
  // konspekt
  "KONSPEKT": ["КОНСПЕКТ", "STUDY NOTES"], "Reja": ["План", "Outline"], "Qiziqarli fakt": ["Интересный факт", "Fun fact"], "Klaster": ["Кластер", "Cluster"],
  "Izoh": ["Пояснение", "Note"], "Sxemalar va infografikalar": ["Схемы и инфографика", "Diagrams and infographics"], "Muhim sanalar": ["Важные даты", "Key dates"],
  "Voqea": ["Событие", "Event"], "Asosiy tushunchalar": ["Основные понятия", "Key terms"], "Tushuncha": ["Понятие", "Term"], "Ta’rifi": ["Определение", "Definition"],
  "Eslab qoling!": ["Запомните!", "Remember!"], "Xulosa": ["Вывод", "Summary"], "Takrorlash uchun savollar": ["Вопросы для повторения", "Review questions"],
  // tarqatma
  "ISH VARAG‘I": ["РАБОЧИЙ ЛИСТ", "WORKSHEET"], "ta topshiriq": ["заданий", "tasks"], "jami": ["всего", "total"], "ball": ["балл.", "pts"],
  "topshiriq": ["задание", "Task"], "Bo‘sh joylarni to‘ldiring.": ["Заполните пропуски.", "Fill in the blanks."],
  "Moslashtiring (raqam yoniga harfni yozing).": ["Установите соответствие (напишите букву рядом с цифрой).", "Match (write the letter next to the number)."],
  "To‘g‘ri bo‘lsa «T», noto‘g‘ri bo‘lsa «N» deb yozing.": ["Напишите «В», если верно, и «Н», если неверно.", "Write «T» if true and «F» if false."],
  "Tasdiq": ["Утверждение", "Statement"], "T / N": ["В / Н", "T / F"], "T": ["В", "T"], "N": ["Н", "F"],
  "Voqealarni xronologik tartibda raqamlang (1 — eng birinchisi).": ["Расставьте события в хронологическом порядке (1 — самое раннее).", "Number the events in chronological order (1 — the earliest)."],
  "Tartibi": ["Порядок", "Order"], "Klasterni to‘ldiring": ["Заполните кластер", "Complete the cluster"],
  "Sabab-oqibat sxemasini to‘ldiring.": ["Заполните схему «причина — следствие».", "Complete the cause-and-effect diagram."],
  "Qiyoslash jadvalini to‘ldiring.": ["Заполните сравнительную таблицу.", "Complete the comparison table."], "Sxemani to‘ldiring.": ["Заполните схему.", "Complete the diagram."],
  "Diagrammani tahlil qiling va savolga javob bering.": ["Проанализируйте диаграмму и ответьте на вопрос.", "Analyse the chart and answer the question."],
  "Rasmga qarang va savolga javob bering.": ["Рассмотрите изображение и ответьте на вопрос.", "Look at the picture and answer the question."],
  "Savollarga javob bering.": ["Ответьте на вопросы.", "Answer the questions."], "Natija": ["Результат", "Result"], "To‘plangan ball": ["Набрано баллов", "Score"],
  "O‘QITUVCHI UCHUN": ["ДЛЯ УЧИТЕЛЯ", "FOR THE TEACHER"], "Javoblar": ["Ответы", "Answers"], "Ball": ["Баллы", "Points"], "(namunaviy javoblar)": ["(примерные ответы)", "(sample answers)"],
  // sxemalar
  "SABABLAR": ["ПРИЧИНЫ", "CAUSES"], "OQIBATLAR": ["ПОСЛЕДСТВИЯ", "EFFECTS"],
  // boshqa
  "guruh": ["группа", "group"], "Rasm: Wikimedia Commons": ["Изображение: Wikimedia Commons", "Image: Wikimedia Commons"],
};

export function tr(lang, s) {
  if (!lang || lang === "uz") return s;
  if (lang === "uzc") return toCyr(s);
  const v = D[s];
  return v ? v[lang === "ru" ? 0 : 1] : s;
}
export const T = lang => s => tr(lang, s);
