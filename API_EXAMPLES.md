# API Examples - Готовые примеры

## Проверено и работает ✅

### 1. Регистрация репетитора
```bash
curl -X POST http://localhost:8000/api/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "tutor1",
    "email": "tutor@test.com",
    "password": "pass123",
    "full_name": "Иван Репетитор",
    "role": "tutor"
  }'
```

Ответ:
```json
{
  "username": "tutor1",
  "email": "tutor@test.com",
  "full_name": "Иван Репетитор",
  "role": "tutor",
  "id": 1,
  "invite_code": "09TQHGDQ",  ← Этот код дать ученику
  "created_at": "2026-06-08T21:15:38.007971"
}
```

### 2. Логин репетитора
```bash
curl -X POST http://localhost:8000/api/login \
  -H "Content-Type: application/json" \
  -d '{
    "username": "tutor1",
    "password": "pass123"
  }'
```

Ответ:
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer",
  "user": {
    "id": 1,
    "username": "tutor1",
    "full_name": "Иван Репетитор",
    "role": "tutor",
    "invite_code": "09TQHGDQ"
  }
}
```

### 3. Регистрация ученика
```bash
curl -X POST http://localhost:8000/api/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "student1",
    "email": "student@test.com",
    "password": "pass123",
    "full_name": "Мария Ученица",
    "role": "student"
  }'
```

Ответ:
```json
{
  "username": "student1",
  "email": "student@test.com",
  "full_name": "Мария Ученица",
  "role": "student",
  "id": 2,
  "invite_code": null,  ← У ученика нет invite_code
  "created_at": "2026-06-08T21:16:00.978434"
}
```

### 4. Ученик привязывается к репетитору
```bash
# Логин ученика
TOKEN=$(curl -s -X POST http://localhost:8000/api/login \
  -H "Content-Type: application/json" \
  -d '{"username":"student1","password":"pass123"}' \
  | python3 -c "import sys, json; print(json.load(sys.stdin)['access_token'])")

# Привязка к репетитору по invite_code
curl -X POST "http://localhost:8000/api/link-to-tutor?invite_code=09TQHGDQ" \
  -H "Authorization: Bearer $TOKEN"
```

Ответ:
```json
{
  "message": "Successfully linked to tutor",
  "tutor": {
    "id": 1,
    "full_name": "Иван Репетитор",
    "username": "tutor1"
  }
}
```

### 5. Репетитор смотрит своих учеников
```bash
# Логин репетитора
TOKEN=$(curl -s -X POST http://localhost:8000/api/login \
  -H "Content-Type: application/json" \
  -d '{"username":"tutor1","password":"pass123"}' \
  | python3 -c "import sys, json; print(json.load(sys.stdin)['access_token'])")

# Получить список учеников
curl -X GET "http://localhost:8000/api/my-students" \
  -H "Authorization: Bearer $TOKEN"
```

Ответ:
```json
{
  "students": [
    {
      "id": 2,
      "username": "student1",
      "full_name": "Мария Ученица",
      "email": "student@test.com"
    }
  ]
}
```

### 6. Создать урок (репетитор)
```bash
curl -X POST "http://localhost:8000/api/lessons" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "student_id": 2,
    "title": "Математика - Производные",
    "description": "Разберем основы производных",
    "scheduled_at": "2026-06-10T15:00:00",
    "duration_minutes": 60
  }'
```

## Полный список endpoints

### Auth
- `POST /api/register` - регистрация (tutor или student)
- `POST /api/login` - логин, возвращает JWT token
- `GET /api/me` - информация о текущем пользователе

### Связи
- `POST /api/link-to-tutor?invite_code=XXX` - ученик привязывается к репетитору
- `GET /api/my-students` - репетитор видит своих учеников
- `GET /api/my-tutors` - ученик видит своих репетиторов

### Lessons
- `POST /api/lessons` - создать урок (только репетитор)
- `GET /api/lessons` - получить уроки (репетитор видит свои, ученик свои)

### Homework
- `POST /api/homework` - создать домашку (только репетитор)
- `GET /api/homework` - список домашек

### Goals
- `POST /api/goals` - создать цель для ученика (только репетитор)
- `GET /api/goals?student_id=X` - цели ученика

### Messages
- `POST /api/messages` - отправить сообщение
- `GET /api/messages/{user_id}` - переписка с пользователем

## Важно

- Все защищенные endpoints требуют заголовок: `Authorization: Bearer <token>`
- Token получается при логине
- Password хешируется через SHA256 (в production лучше использовать bcrypt с salt)
- Invite-код генерируется автоматически только для репетиторов
- Multi-tenant: репетитор видит только своих учеников, ученик только своих репетиторов
