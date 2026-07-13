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

## Тестовые пользователи
Создаются идемпотентным скриптом (переживает пересоздание БД):
```bash
cd backend && ../venv/bin/python seed.py
```
- Репетитор: `tutor` / `tutor123`
- Ученик: `student` / `student123` (уже привязан, баланс уроков заведён)

## Текущая задача
Все основные фичи готовы (13 июля 2026). Свою доску и видеозвонки НЕ делаем.

## Функционал
0. **Multi-tenant** ✓ - платформа для всех репетиторов
1. **Регистрация/Логин** ✓ - JWT, bcrypt (легаси SHA256 перехешируется при логине), SECRET_KEY в .env
2. **Привязка учеников** ✓ - через invite-код репетитора
3. **Расписание** ✓ - уроки (в т.ч. повторяющиеся), отметка «Проведён», экспорт в iCal (.ics)
4. **Домашние задания** ✓ - создание, сдача учеником, оценка+фидбек, вложения (uploads/, до 10 МБ)
5. **Цели** ✓ - отслеживание прогресса
6. **Чат** ✓ - WebSocket реал-тайм (backend/ws_chat.py) с REST-фолбэком, кнопка общей доски (ссылка на excalidraw.com)
7. **Оплата** ✓ - баланс оплаченных уроков на пару репетитор-ученик, списание при завершении урока
8. **Заметки** ✓ - приватные заметки репетитора о учениках
9. **Аналитика** ✓ - /analytics, Chart.js: уроки по неделям, % сдачи домашек

## Технические заметки
- `database.migrate_schema()` на старте добавляет недостающие колонки (create_all не изменяет существующие таблицы)
- Полный e2e-тест API: сценарии в scratchpad прогонялись 13.07.2026, 26/26 passed
