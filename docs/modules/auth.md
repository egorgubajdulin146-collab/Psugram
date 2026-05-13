# Module: Auth

Папка: `apps/api-java/src/main/java/ru/psu/psugram/api/auth`

## Назначение
- Регистрация без email.
- Вход по `login + password`.
- Получение и обновление текущего профиля (`/me`).
- Выдача JWT токена.

## Зачем вообще отдельный auth-модуль

Auth - это граница доверия системы.
Если сделать его неаккуратно, любой другой модуль можно обойти.

Что auth-модуль централизует:
- создание и проверку учетных данных;
- формат пользовательского идентификатора (`login#xxxxx`);
- выпуск токена с identity пользователя;
- базовую защиту от brute-force.

## Контракты

### `POST /api/auth/register`
Вход:
```json
{
  "login": "chillfox",
  "password": "secret123",
  "displayName": "Chill Fox"
}
```

Выход:
```json
{
  "token": "jwt",
  "user": {
    "id": "...",
    "login": "chillfox",
    "tag": "chillfox#12345",
    "displayName": "Chill Fox",
    "createdAt": "...",
    "lastSeenAt": "..."
  }
}
```

### `POST /api/auth/login`
Вход:
```json
{
  "login": "chillfox",
  "password": "secret123"
}
```

Выход: такой же формат, как у `register`.

### `GET /api/auth/me`
Требует `Authorization: Bearer <token>`.

### `PATCH /api/auth/me`
Требует `Authorization: Bearer <token>`.

Вход (пример):
```json
{
  "displayName": "New Name",
  "currentPassword": "old-pass-123",
  "newPassword": "new-pass-123"
}
```

Правила:
- можно обновить только `displayName`;
- для смены пароля нужны оба поля: `currentPassword` и `newPassword`;
- если не передано ни одного валидного поля, вернется ошибка валидации.

## Валидация
- `login`: 3-20 символов, `[a-zA-Z0-9_]`, на сервере нормализуется в lower-case.
- `password`: 6-72.
- `displayName`: 2-32 (optional).
- `currentPassword` и `newPassword`: 6-72 (optional, но только парой).

Валидация `PATCH /me` дополнительно проверяет:
- нельзя отправить только одно из полей пароля;
- нельзя отправить пустой payload без обновляемых полей.

## Как работает register (шаг за шагом)

1. `zod` валидирует payload.
2. `login` приводится к lower-case.
3. Проверяется, что такой `login` еще не занят.
4. Генерируется `tag` формата `login#xxxxx`.
5. Пароль хэшируется: `bcrypt(password + PSUGRAM_PASSWORD_PEPPER)`.
6. Создается запись в таблице `users`.
7. Подписывается JWT и отправляется клиенту.

## Как работает login (шаг за шагом)

1. Находим пользователя по `login`.
2. Сравниваем пароль с `password_hash`.
3. Если проверка прошла - обновляем `last_seen_at`.
4. Генерируем bearer token, сохраняем в БД только его HMAC-хэш и возвращаем клиенту raw token.

Примечание по совместимости:
- есть fallback-логика для старых хэшей без pepper и автоматическое обновление хэша после успешного входа.

## Как работает update profile (шаг за шагом)

1. Проверяем, что пользователь существует.
2. Если пришел `displayName`, сравниваем с текущим и обновляем при изменении.
3. Если пришла пара `currentPassword/newPassword`, проверяем текущий пароль.
4. При успехе хэшируем новый пароль и обновляем `password_hash`.
5. Пишем audit событие `auth.profile.update`.

## Как работает проверка токена (`requireAuth`)

- Берется токен из `Authorization`.
- Для медиа-раздачи также поддерживается `?token=...`.
- JWT проверяется через `JWT_SECRET`.
- В `req.authUser` кладется `userId/login/tag`.
- Обновляется `last_seen_at`.

Почему обновляем `last_seen_at` именно в middleware:
- не нужно дублировать это в каждом роуте;
- online/offline считается последовательно и одинаково для всех модулей.

## Почему выбран JWT

Плюсы для MVP:
- stateless auth (не нужен серверный session store);
- просто масштабировать API по процессам;
- легко использовать для защищенных API и медиа URL.

Минусы:
- отозвать один конкретный токен сложнее без blacklist/rotation.

## Безопасность
- Пароль хранится только в виде bcrypt-хэша + pepper.
- На `register/login` включен in-memory rate limit.
- Успешные события `auth.register`, `auth.login` и `auth.profile.update` пишутся в `audit_logs`.

## UX примечание
На фронте (`apps/web/src/features/auth/AuthView.tsx`) перед входом/регистрацией:
- показывается предупреждение, что проект учебный;
- пользователь обязан отметить чекбокс согласия.

## Частые ошибки новичка

1. Доверять login без нормализации регистра.
2. Хранить пароли в открытом виде.
3. Выдавать слишком подробные ошибки в login (`user not found` vs `wrong password`).
4. Забывать ограничивать частоту auth-запросов.

## Файлы
- `auth.schemas.ts`
- `auth.service.ts`
- `auth.routes.ts`
