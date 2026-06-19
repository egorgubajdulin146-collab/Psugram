# Схема базы данных PSUgram

Эта схема описывает текущую backend-модель Java Spring Boot / Spring Data JPA.

Локально проект использует H2, а для production-направления предусмотрен PostgreSQL. Таблицы создаются по JPA Entity-классам.

## ER-диаграмма

```mermaid
erDiagram
  USER_ACCOUNTS ||--o{ AUTH_TOKENS : "имеет токены"
  USER_ACCOUNTS ||--o{ CHAT_DIALOGS : "создаёт чаты"
  USER_ACCOUNTS ||--o{ CHAT_MEMBERS : "участвует"
  USER_ACCOUNTS ||--o{ CHAT_MESSAGES : "отправляет"
  USER_ACCOUNTS ||--o{ MESSAGE_REPORTS : "создаёт жалобы"

  CHAT_DIALOGS ||--o{ CHAT_MEMBERS : "содержит участников"
  CHAT_DIALOGS ||--o{ CHAT_MESSAGES : "содержит сообщения"

  CHAT_MESSAGES ||--o{ MESSAGE_REPORTS : "может иметь жалобы"

  USER_ACCOUNTS {
    string id PK
    string phone UK "AES-GCM encrypted"
    string password_hash "bcrypt + pepper"
    string display_name
    string handle UK
    boolean verified
    boolean banned
    string student_ticket "AES-GCM encrypted"
    string avatar_file_name
    string avatar_stored_file_name UK
    string avatar_mime_type
    datetime created_at
  }

  AUTH_TOKENS {
    string token PK "HMAC-SHA-256 token hash"
    string user_id FK
    datetime created_at
  }

  CHAT_DIALOGS {
    string id PK
    string title
    string type "DIRECT or GROUP"
    string owner_user_id FK
    datetime created_at
  }

  CHAT_MEMBERS {
    string id PK
    string chat_id FK
    string user_id FK
    string role "owner or member"
    datetime joined_at
  }

  CHAT_MESSAGES {
    string id PK
    string chat_id FK
    string sender_user_id FK
    string text "max 2000"
    string kind "text, file, voice, video_note, sticker"
    string file_name
    string stored_file_name
    string mime_type
    long file_size
    double duration_sec
    string reply_to_message_id
    boolean pinned
    string reactions_json "max 4000"
    datetime created_at
    datetime edited_at
  }

  MESSAGE_REPORTS {
    string id PK
    string message_id FK
    string reporter_user_id FK
    string reason "max 500"
    string status "PENDING, RESOLVED, DISMISSED"
    string reviewed_by_user_id
    datetime reviewed_at
    string review_comment "max 500"
    datetime created_at
  }
```

## Основные таблицы

### `user_accounts`

Хранит пользователей.

Главные поля:
- `id` - UUID пользователя.
- `phone` - телефон, шифруется AES-GCM.
- `password_hash` - bcrypt-хэш пароля с server-side pepper.
- `display_name` - имя в интерфейсе.
- `handle` - уникальный username.
- `verified` - подтверждён ли пользователь.
- `banned` - заблокирован ли пользователь.
- `student_ticket` - номер студенческого билета, шифруется AES-GCM.
- `avatar_*` - данные аватара.

### `auth_tokens`

Хранит токены авторизации.

Важно: в базе лежит не raw token, а HMAC-SHA-256 hash токена.

Связь:
- один пользователь `user_accounts` может иметь много токенов `auth_tokens`.

### `chat_dialogs`

Хранит чаты.

Главные поля:
- `id` - UUID чата.
- `title` - название.
- `type` - тип чата: `DIRECT` или `GROUP`.
- `owner_user_id` - владелец/создатель чата.

### `chat_members`

Связующая таблица между пользователями и чатами.

Она нужна, потому что:
- один пользователь может состоять во многих чатах;
- один чат содержит много пользователей.

Поля:
- `chat_id` - ссылка на чат.
- `user_id` - ссылка на пользователя.
- `role` - роль участника, например `owner` или `member`.

### `chat_messages`

Хранит сообщения.

Главные поля:
- `chat_id` - в каком чате сообщение.
- `sender_user_id` - кто отправил.
- `text` - текст сообщения, уже после backend-фильтра мата.
- `kind` - тип сообщения: текст, файл, голосовое, кружок, стикер.
- `stored_file_name` - имя файла на сервере, если это вложение.
- `reply_to_message_id` - ответ на другое сообщение.
- `pinned` - закреплено ли сообщение.
- `reactions_json` - реакции, сохранённые JSON-строкой.

### `message_reports`

Хранит жалобы на сообщения и файлы.

Главные поля:
- `message_id` - сообщение, на которое пожаловались.
- `reporter_user_id` - кто отправил жалобу.
- `reason` - причина.
- `status` - статус жалобы.
- `reviewed_by_user_id` - какой админ рассмотрел.
- `reviewed_at` - когда рассмотрел.
- `review_comment` - комментарий администратора.

Есть ограничение уникальности:

```text
message_id + reporter_user_id
```

То есть один пользователь не может бесконечно отправлять одинаковую жалобу на одно и то же сообщение.

## Как объяснить на защите

Можно сказать так:

> База данных построена вокруг пользователей, чатов, участников чатов, сообщений, токенов авторизации и жалоб. Пользователь может состоять во многих чатах через таблицу `chat_members`. Сообщения относятся к конкретному чату и конкретному отправителю. Жалобы относятся не ко всему личному чату, а к конкретному сообщению или вложению. Пароли хранятся как bcrypt-хэш, токены как HMAC-хэш, а телефон и студенческий билет шифруются AES-GCM.
