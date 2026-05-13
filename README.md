# PSUgram MVP

PSUgram — учебный мессенджер для одного вуза: регистрация по номеру телефона, профиль с Telegram-like ID, подтверждение аккаунта по номеру студенческого билета, личные чаты, учебные группы, тёмная/светлая тема и интерфейс в стиле Telegram.

## Текущий статус

В проекте остался один основной backend:

- `apps/api-java` — backend на Java + Spring Boot.
- `apps/web` — frontend на React + Vite.

Локально frontend смотрит на Java API: `http://localhost:8080`.

## Что уже работает в Java backend

- регистрация по номеру телефона и паролю;
- вход по номеру телефона и паролю;
- bcrypt + server-side pepper для паролей;
- хранение auth tokens в БД только в виде HMAC-хэша;
- шифрование телефона и студенческого билета в БД через server-side data key;
- получение текущего пользователя;
- профиль пользователя;
- Telegram-like ID через `@id`;
- верификация профиля по номеру студенческого билета;
- поиск пользователей;
- создание и список чатов;
- создание и удаление групп;
- сообщения: список, отправка, редактирование, удаление;
- загрузка и скачивание файлов;
- серверное хранение голосовых сообщений и кружков;
- пересылка сообщений;
- поиск по сообщениям;
- реакции на сообщения;
- WebSocket realtime для обновления чатов;
- системные emoji;
- базовый link preview;
- локальная H2 база для разработки.

## Что ещё осталось доделать

- звонки;
- полноценные роли/права в группах;
- PostgreSQL-режим для нормального сервера;
- production security через JWT-фильтр.

## Структура проекта

- `apps/web` — frontend на React + Vite.
- `apps/api-java` — backend на Java + Spring Boot.
- `docs` — документация и заметки по проекту.

## Быстрый запуск всего проекта

Требования:

- Java 21+;
- Maven.
- Node.js 20+;
- npm.

Команды:

```bash
npm install
npm run dev
```

Проверка:

```text
http://localhost:8080/api/health
```

Открыть frontend:

```text
http://localhost:5173
```

## Раздельный запуск

Backend:

```bash
mvn -f apps/api-java/pom.xml spring-boot:run
```

Frontend:

В отдельном терминале из корня проекта:

```bash
npm run dev:web
```

Открыть:

```text
http://localhost:5173
```

Локальный файл `apps/web/.env` должен содержать:

```env
VITE_API_URL=http://localhost:8080
```

## Основные Java API endpoint-ы

Auth:

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `PATCH /api/auth/me`

Profile:

- `GET /api/profile/me`
- `PATCH /api/profile/me`

Users:

- `GET /api/users/search?q=`
- `GET /api/users/{userId}/profile`

Chats:

- `GET /api/chats`
- `POST /api/chats`

Groups:

- `DELETE /api/groups/{groupId}`

Messages:

- `GET /api/messages/chat/{chatId}`
- `GET /api/messages/chat/{chatId}/search?q=`
- `POST /api/messages/chat/{chatId}`
- `PATCH /api/messages/{messageId}`
- `DELETE /api/messages/{messageId}`
- `POST /api/messages/{messageId}/forward`

System:

- `GET /api/system/emojis`
- `GET /api/system/link-preview?url=`

## Как работает верификация студента

Пользователь указывает номер студенческого билета в профиле. Backend проверяет формат:

- факультет: `ИКНТ`, `ФМИ`, `ФС`, `ФК`, `ИП`;
- дальше идут цифры;
- первая цифра не может быть `0`.

Если номер проходит проверку, аккаунт получает `verified = true`, и frontend может показывать галочку.

## Важное ограничение

Это учебный MVP, не production-ready система. Для реального запуска на 500+ человек нужно отдельно доделать PostgreSQL, хранение файлов, HTTPS, нормальную авторизацию, резервные копии и мониторинг.
