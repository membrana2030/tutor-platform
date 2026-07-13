# Быстрое решение проблемы с invite-кодом

## Причина
В localStorage сохранились старые данные пользователя без поля `invite_code`.

## Решение

### Вариант 1: Через браузер (проще всего)

1. Открой http://localhost:8000/login
2. Нажми **F12** (откроется DevTools)
3. Перейди на вкладку **Console**
4. Введи команду:
   ```javascript
   localStorage.clear()
   ```
5. Нажми **Enter**
6. Закрой DevTools
7. Залогинься заново как:
   - Логин: `test_tutor`
   - Пароль: `tutor123`
8. Теперь на dashboard будет виден invite-код: **6QIZV18W**

### Вариант 2: Создать нового репетитора

```bash
curl -X POST http://localhost:8000/api/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "new_tutor",
    "email": "new_tutor@test.com",
    "password": "password123",
    "full_name": "Новый Репетитор",
    "role": "tutor"
  }'
```

Вернет новый invite-код. Потом залогинься на сайте с этими данными.

### Вариант 3: Проверить что сохранено

Открой Console (F12) и введи:
```javascript
console.log(JSON.parse(localStorage.getItem('user')))
```

Если там нет поля `invite_code` - значит нужно почистить localStorage (вариант 1).

---

## Тестовые данные (после очистки localStorage)

**Репетитор:**
- Логин: `test_tutor`
- Пароль: `tutor123`
- Invite-код: `6QIZV18W`

**Ученик:**
- Логин: `test_student`
- Пароль: `student123`
- Уже привязан к репетитору выше
