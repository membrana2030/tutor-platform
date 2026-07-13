# Проект: Tutor Platform

## Стек
- Язык: Python
- Фреймворк: FastAPI
- БД: SQLite
- Frontend: HTML/CSS/JS (Jinja2 templates)
- Окружение: Linux, venv

## Структура проекта
```
tutor-platform/
├── backend/
│   ├── main.py           # FastAPI app
│   ├── models.py         # SQLAlchemy models
│   ├── database.py       # Database config
│   └── tutor_platform.db # SQLite database
├── frontend/
│   ├── static/
│   │   ├── css/style.css
│   │   └── js/main.js
│   └── templates/
│       ├── base.html
│       ├── index.html
│       ├── dashboard.html
│       ├── schedule.html
│       ├── homework.html
│       ├── goals.html
│       └── chat.html
├── requirements.txt
└── CLAUDE.md
```

## Запуск
```bash
# Создать виртуальное окружение
python3 -m venv venv
source venv/bin/activate

# Установить зависимости
pip install -r requirements.txt

# Запустить сервер
cd backend
python main.py
```

Сервер запустится на http://localhost:8000

## Текущая задача
Базовая структура сайта создана ✓
Добавлена multi-tenant архитектура ✓ (каждый репетитор со своими учениками)
Следующий шаг: Регистрация/логин + привязка учеников к репетиторам

## Функционал
0. **Multi-tenant** - платформа для всех репетиторов, не только для автора
1. **Регистрация/Логин** - для репетиторов и учеников
2. **Привязка учеников** - через invite-код репетитора
3. **Расписание** - планирование уроков (с tutor_id)
4. **Домашние задания** - создание и проверка (с tutor_id)
5. **Цели** - отслеживание прогресса учеников (с tutor_id)
6. **Чат** - общение между репетитором и учениками
7. **Доска** (в разработке) - реал-тайм whiteboard
8. **Видеозвонки** (планируется) - Jitsi Meet
9. **Аналитика** (планируется) - графики прогресса
