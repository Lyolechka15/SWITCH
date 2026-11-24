export const currentMemberId = "olga";
export const demoBalance = 8.5;
export const teachers = [
  { id: "alexey", name: "Алексей Петров", initials: "А", skill: "Python", level: "Advanced",
    rating: 4.9, availability: "Сегодня после 18:00", city: "Москва", age: 32, fullName: "Петров Алексей Сергеевич",
    bio: "Помогаю освоить Python через практические задачи.", learning: ["Графический дизайн"], switchLevel: 7, balance: 12 },
  { id: "maria", name: "Мария Соколова", initials: "М", skill: "Иллюстрация", level: "Advanced",
    rating: 4.8, availability: "Завтра", city: "Казань", age: 28, fullName: "Соколова Мария Андреевна",
    bio: "Преподаю цифровую иллюстрацию и люблю разбирать визуальные идеи.", learning: ["Фотография"], switchLevel: 8, balance: 16 },
  { id: "elena", name: "Елена Воронова", initials: "Е", skill: "Английский язык", level: "Upper-intermediate",
    rating: 4.9, availability: "В пятницу", city: "Санкт-Петербург", age: 30, fullName: "Воронова Елена Игоревна",
    bio: "Помогаю говорить по-английски увереннее в работе и путешествиях.", learning: ["Публичные выступления"], switchLevel: 7, balance: 11 },
  { id: "ivan", name: "Иван Морозов", initials: "И", skill: "Фотография", level: "Intermediate",
    rating: 4.7, availability: "На этой неделе", city: "Екатеринбург", age: 34, fullName: "Морозов Иван Дмитриевич",
    bio: "Делюсь опытом съёмки портретов и работы со светом.", learning: ["Python"], switchLevel: 5, balance: 7 },
] as const;
