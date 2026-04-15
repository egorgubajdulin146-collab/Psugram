# PSUgram MVP

PSUgram — учебный мессенджер для одного вуза: регистрация по номеру телефона, профиль с Telegram-like ID, подтверждение аккаунта по номеру студенческого билета, личные чаты, учебные группы, тёмная/светлая тема и интерфейс в стиле Telegram.

## Текущий статус

Сейчас в репозитории есть две backend-части:

- `apps/api-java` — новый основной backend на Java + Spring Boot. Его переносим дальше и тестируем.
- `apps/api` — старый Node.js backend. Он временно оставлен как рабочая страховка и будет удалён только после того, как Java-версия будет проверена.

Frontend:

- `apps/web` — React + Vite.
- Локально frontend теперь смотрит на Java API: `http://localhost:8080`.

## Что уже перенесено в Java backend

- регистрация по номеру телефона и паролю;
- вход по номеру телефона и паролю;
- получение текущего пользователя;
- профиль пользователя;
- Telegram-like ID через `@id`;
- верификация профиля по номеру студенческого билета;
- поиск пользователей;
- создание и список чатов;
- создание и удаление групп;
- сообщения: список, отправка, редактирование, удаление;
- пересылка сообщений;
- поиск по сообщениям;
- системные emoji;
- базовый link preview;
- локальная H2 база для разработки.

## Что ещё осталось перенести с Node на Java

- загрузка и скачивание файлов;
- серверное хранение голосовых сообщений и кружков;
- WebSocket realtime;
- звонки;
- реакции на сообщения;
- полноценные роли/права в группах;
- PostgreSQL-режим для нормального сервера;
- production security через JWT-фильтр;
- удаление старого `apps/api`, когда Java будет проверена.

## Структура проекта

- `apps/web` — frontend на React + Vite.
- `apps/api-java` — новый backend на Java + Spring Boot.
- `apps/api` — legacy backend на Node.js, временно оставлен до завершения переноса.
- `docs` — документация и заметки по проекту.

## Быстрый запуск Java backend

Требования:

- Java 21+;
- Maven.

Команды:

```bash
cd apps/api-java
mvn spring-boot:run
```

Проверка:

```text
http://localhost:8080/api/health
```

## Быстрый запуск frontend

В отдельном терминале из корня проекта:

```bash
npm install
npm run dev --workspace @psugram/web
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
