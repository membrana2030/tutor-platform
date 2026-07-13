# Система регистрации и привязки учеников

## Флоу для репетитора

1. **Регистрация репетитора**
   ```
   POST /api/register
   {
     "username": "teacher123",
     "email": "teacher@email.com",
     "password": "password123",
     "full_name": "Иван Петров",
     "role": "tutor"
   }
   ```
   
   Ответ:
   ```json
   {
     "id": 1,
     "username": "teacher123",
     "email": "teacher@email.com",
     "full_name": "Иван Петров",
     "role": "tutor",
     "invite_code": "ABC12DEF",  // <- Автоматически генерируется
     "created_at": "2026-06-08T..."
   }
   ```

2. **Логин**
   ```
   POST /api/login
   {
     "username": "teacher123",
     "password": "password123"
   }
   ```
   
   Ответ:
   ```json
   {
     "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
     "token_type": "bearer",
     "user": {
       "id": 1,
       "username": "teacher123",
       "full_name": "Иван Петров",
       "role": "tutor",
       "invite_code": "ABC12DEF"
     }
   }
   ```

3. **Репетитор делится своим invite_code с учениками**
   - Показывает его в личном кабинете
   - Ученик вводит этот код при привязке

4. **Просмотр своих учеников**
   ```
   GET /api/my-students
   Authorization: Bearer <token>
   ```

## Флоу для ученика

1. **Регистрация ученика**
   ```
   POST /api/register
   {
     "username": "student123",
     "email": "student@email.com",
     "password": "password123",
     "full_name": "Мария Сидорова",
     "role": "student"
   }
   ```
   
   Ответ (без invite_code, т.к. student):
   ```json
   {
     "id": 2,
     "username": "student123",
     "email": "student@email.com",
     "full_name": "Мария Сидорова",
     "role": "student",
     "invite_code": null,
     "created_at": "2026-06-08T..."
   }
   ```

2. **Логин**
   ```
   POST /api/login
   {
     "username": "student123",
     "password": "password123"
   }
   ```

3. **Привязка к репетитору через invite-код**
   ```
   POST /api/link-to-tutor?invite_code=ABC12DEF
   Authorization: Bearer <student_token>
   ```
   
   Ответ:
   ```json
   {
     "message": "Successfully linked to tutor",
     "tutor": {
       "id": 1,
       "full_name": "Иван Петров",
       "username": "teacher123"
     }
   }
   ```

4. **Просмотр своих репетиторов**
   ```
   GET /api/my-tutors
   Authorization: Bearer <student_token>
   ```

## Важные моменты

### Multi-tenant изоляция
- Репетитор видит только своих учеников
- Ученик видит только своих репетиторов
- Уроки, домашки, цели фильтруются по `tutor_id`

### Безопасность
- Пароли хешируются через bcrypt
- JWT токен для аутентификации (expires через 7 дней)
- Каждый endpoint проверяет роль пользователя

### Invite-код
- Генерируется автоматически при регистрации репетитора
- 8 символов (A-Z, 0-9)
- Уникальный для каждого репетитора
- Ученик может быть привязан к нескольким репетиторам

## API Endpoints (полный список)

### Auth
- `POST /api/register` - регистрация
- `POST /api/login` - логин
- `GET /api/me` - инфо о текущем пользователе

### Связи
- `POST /api/link-to-tutor?invite_code=XXX` - ученик привязывается к репетитору
- `GET /api/my-students` - список учеников репетитора
- `GET /api/my-tutors` - список репетиторов ученика

### Lessons
- `POST /api/lessons` - создать урок (tutor)
- `GET /api/lessons` - получить уроки

### Homework
- `POST /api/homework` - создать домашку (tutor)
- `GET /api/homework` - список домашек

### Goals
- `POST /api/goals` - создать цель (tutor)
- `GET /api/goals?student_id=X` - цели ученика

### Messages
- `POST /api/messages` - отправить сообщение
- `GET /api/messages/{user_id}` - переписка с пользователем

## Следующие шаги

1. ✅ Backend API готов
2. TODO: Страницы регистрации/логина (HTML формы)
3. TODO: Сохранение JWT токена в localStorage
4. TODO: Страница с invite-кодом для репетитора
5. TODO: Страница привязки к репетитору для ученика
6. TODO: Middleware для проверки авторизации на фронте
