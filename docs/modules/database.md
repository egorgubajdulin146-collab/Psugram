# Module: Database

Папка: `apps/api/src/db`

## Назначение
- Подключение SQLite (`better-sqlite3`).
- Применение миграций на старте API.
- Хранение пользователей, диалогов, сообщений, вложений, реакций и audit-событий.

## Почему в MVP выбран SQLite

Плюсы:
- быстро стартует без внешнего сервера БД;
- отлично подходит для первых итераций и low/medium нагрузки;
- простые бэкапы (один файл).

Минусы:
- ограниченная горизонтальная масштабируемость;
- меньше возможностей для сложной распределенной нагрузки по сравнению с Postgres.

## Схема данных (концептуально)

- `users` 1<->N `dms` (через `user_a_id` и `user_b_id`)
- `dms` 1<->N `messages`
- `messages` 0..1 <-> 1 `attachments`
- `messages` 1<->N `message_reads`
- `messages` 1<->N `message_reactions`
- `users` 1<->N `blocked_users` (как blocker и blocked)
- `audit_logs` хранит события по всем модулям

## Таблицы

### `users`
- профиль пользователя, логин, тег `login#xxxxx`, `password_hash`, `last_seen_at`.

### `dms`
- диалог между двумя пользователями (`user_a_id`, `user_b_id`).
- `CHECK (user_a_id < user_b_id)` для нормализации пары.

### `messages`
- сообщения в DM.
- ключевые поля:
  - `content` (зашифрованный для `text/gif`),
  - `message_type`,
  - `attachment_id`,
  - `media_duration_sec`,
  - `waveform_json`,
  - `edited_at`,
  - `reply_to_message_id`.

### `attachments`
- метаданные вложений, физически файлы хранятся на диске в зашифрованном виде.

### `message_reads`
- когда пользователь прочитал входящее сообщение.

### `message_reactions`
- реакции на сообщения (`PRIMARY KEY (message_id, user_id, emoji)`).

### `blocked_users`
- блокировки между пользователями.

### `audit_logs`
- аудит событий (`action`, `meta_json`, `created_at`).

## Индексы и зачем они нужны

- `idx_messages_dm_created`
  - ускоряет чтение истории сообщений DM и cursor pagination.

- `idx_dms_user_a`, `idx_dms_user_b`
  - ускоряют получение списка диалогов пользователя.

- `idx_attachments_dm`
  - ускоряет выборку вложений в рамках диалога.

- `idx_message_reads_user`
  - ускоряет операции по read status.

- `idx_message_reactions_message`
  - ускоряет агрегирование реакций по сообщению.

- `idx_blocked_users_blocked`
  - ускоряет проверки блокировок.

- `idx_audit_logs_created`
  - ускоряет просмотр журнала событий во времени.

## Миграции

- `runMigrations()` создает таблицы/индексы через `IF NOT EXISTS`.
- Для обратной совместимости используется `hasColumn(...)` + `ALTER TABLE ... ADD COLUMN`.

Почему это важно для джуна:
- в реальном проекте схема БД всегда эволюционирует;
- нужно уметь безопасно обновлять старые инсталляции, не ломая данные.

## Практические заметки

1. Не храните большие бинарные данные прямо в `messages` - для этого есть `attachments`.
2. На уровне БД фиксируйте инварианты (например, один DM на пару пользователей).
3. Всегда думайте об индексах для самых частых запросов.

## Файлы
- `client.ts`
- `migrate.ts`
