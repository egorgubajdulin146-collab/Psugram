# Module: Direct Messages (DM)

Папка: `apps/api-java/src/main/java/ru/psu/psugram/api/chat` и `apps/api-java/src/main/java/ru/psu/psugram/api/message`

## Назначение
- Создание/получение приватного диалога между 2 пользователями.
- Список ЛС и последние сообщения.
- Сообщения `text | gif | attachment | image | voice | video_note`.
- Reply на сообщения (`replyToMessageId`).
- Реакции на сообщения.
- Read-receipts для сообщений отправителя.
- Редактирование и удаление своих сообщений.
- Поиск по сообщениям в диалоге с пагинацией.
- Загрузка/выдача вложений до 15MB.
- Удаление диалога.

## Почему DM-модуль - это "сердце" чата

Именно здесь сходятся:
- бизнес-правила доступа;
- производительность (пагинация);
- UX-фичи (reply/reactions/read);
- безопасность (шифрование, проверки membership);
- хранение и выдача медиа.

## Контракты

### `POST /api/dms/open`
Вход:
```json
{ "tag": "chillfox#12345" }
```

Ответ:
```json
{
  "dm": {
    "id": "...",
    "peer": {
      "id": "...",
      "login": "chillfox",
      "tag": "chillfox#12345",
      "displayName": "Chill Fox",
      "isOnline": true,
      "lastSeenAt": "2026-02-21T10:00:00.000Z",
      "isBlockedByMe": false,
      "hasBlockedMe": false
    }
  }
}
```

### `GET /api/dms`
Список диалогов с:
- `updatedAt`
- `peer`
- `lastMessage`
- `unreadCount` (количество непрочитанных входящих сообщений для текущего пользователя).

### `GET /api/dms/:dmId/messages?limit=40&before=<cursor>`
- Возвращает страницу сообщений в порядке `старые -> новые`.
- `before` - opaque cursor для загрузки более старых сообщений.
- В ответе: `messages`, `hasMore`, `nextCursor`.

Поля сообщения:
- `type`: `text | gif | attachment | image | voice | video_note`
- `attachment` (если есть вложение)
- `isReadByRecipient` (для сообщений отправителя)
- `durationSec`, `waveform` (voice/video)
- `editedAt`
- `replyTo`
- `reactions`

### `POST /api/dms/:dmId/messages`
Вход:
```json
{ "content": "Привет", "type": "text", "replyToMessageId": "optional_message_id" }
```

Для GIF:
```json
{ "content": "https://...gif", "type": "gif" }
```

### `POST /api/dms/:dmId/attachments`
- `multipart/form-data`
- поле `file`
- лимит: `MAX_ATTACHMENT_MB` (по умолчанию 15)
- optional metadata:
  - `messageType`: `attachment | image | voice | video_note`
  - `replyToMessageId`
  - `durationSec`
  - `waveform` (JSON-массив)

### `PATCH /api/dms/:dmId/messages/:messageId`
Редактирование своего `text/gif` сообщения:
```json
{ "content": "Обновленный текст" }
```

### `DELETE /api/dms/:dmId/messages/:messageId`
Удаление только своего сообщения.

### `POST /api/dms/:dmId/messages/:messageId/reactions/toggle`
Вход:
```json
{ "emoji": "👍" }
```

Выход:
```json
{
  "messageId": "...",
  "reactions": [
    { "emoji": "👍", "count": 2, "reactedByMe": true }
  ]
}
```

### `GET /api/dms/:dmId/messages/search?q=...&limit=...&before=...`
- Поиск по расшифрованному контенту сообщений `text/gif`.
- Cursor-pagination по всей истории диалога.
- Ответ: `messages`, `hasMore`, `nextCursor`.

### `GET /api/dms/attachments/:attachmentId/download`
Скачивание вложения (auth обязателен).

### `DELETE /api/dms/:dmId`
Удаление диалога целиком.

## Как работает сообщение (жизненный цикл)

### Текст/GIF
1. Проверяем, что пользователь состоит в DM.
2. Проверяем блокировки между участниками.
3. Валидируем payload.
4. При `replyToMessageId` проверяем, что целевое сообщение из того же DM.
5. Шифруем `content`.
6. Сохраняем запись в `messages`.
7. Обновляем `dms.updated_at`.
8. Возвращаем клиенту расшифрованный контент для immediate render.

### Вложение
1. Frontend отправляет multipart-запрос в `POST /api/messages/chat/{chatId}/attachments`.
2. Backend проверяет membership в чате.
3. Файл сохраняется в `apps/api-java/data/message-attachments`.
4. В `chat_messages` сохраняются `kind`, имя файла, MIME-тип, размер и длительность для voice/video note.
5. Клиент получает `mediaUrl` и открывает файл через `GET /api/messages/{messageId}/attachment?token=...`.

## Read receipts

Что делает backend при чтении `GET /messages`:
- `INSERT OR IGNORE` в `message_reads` для всех входящих сообщений текущего DM.

Как вычисляется `isReadByRecipient`:
- для исходящего сообщения проверяется, есть ли запись в `message_reads` от peer-пользователя.

Почему это удобно:
- минимум дополнительной логики на клиенте;
- read state хранится централизованно.

Дополнительно в текущей реализации:
- `getDmMessages` возвращает внутренний признак `readStateChanged`;
- если read-state действительно изменился, роут публикует realtime-событие `dm.updated` с `reason: "read"` для обоих участников.

## Пагинация сообщений: зачем и как

### Зачем
- не тянем сразу всю историю;
- быстрее первый экран;
- меньше трафика и памяти.

### Как
- курсор кодирует `(createdAt, id)`;
- `before` означает "дай более старые";
- сортировка на SQL стороне: `ORDER BY created_at DESC, id DESC`;
- затем страница разворачивается в `старые -> новые` для удобного рендера.

Почему курсор лучше offset для чатов:
- при параллельной отправке новых сообщений offset может давать пропуски/дубли;
- курсор работает стабильнее на "живых" данных.

## Поиск сообщений по всей истории

- фронт отправляет запросы в `messages/search` с `before`.
- backend сканирует историю батчами, расшифровывает `text/gif`, фильтрует совпадения.
- поиск не ограничен только теми сообщениями, что уже загружены в UI.

Это важный момент: иначе пользователь "не видит" старые совпадения, пока вручную не догрузит всю историю.

## Reply и реакции

### Reply
- хранится `reply_to_message_id`;
- в ответе API формируется компактный `replyTo`-контекст.

### Реакции
- таблица `message_reactions` хранит реакцию каждого пользователя;
- endpoint `toggle` делает add/remove;
- API возвращает уже агрегированные счетчики.

## Realtime-интеграция с DM

DM-роуты публикуют `dm.updated` для обоих участников при:
- `open`;
- `message.send`;
- `attachment.send`;
- `message.edit`;
- `message.delete`;
- `reaction.toggle`;
- `conversation.delete`;
- `read`.

Зачем это нужно:
- клиент быстро обновляет список диалогов и текущую ленту;
- unread/read состояния синхронизируются без ожидания следующего polling-тика.

## Важные решения
- Один DM на пару пользователей (`CHECK user_a_id < user_b_id` + `UNIQUE`).
- Проверка membership на каждом DM endpoint.
- Для отправки сообщений и вложений включен rate limit.
- Текст и GIF в БД шифруются (`AES-256-GCM`).
- Файлы вложений на диске шифруются (`AES-256-GCM`).
- DM-события пишутся в audit: `dm.message.send`, `dm.attachment.send`, `dm.message.edit`, `dm.message.delete`, `dm.message.reaction.toggle`, `dm.conversation.delete`.

## Ограничения MVP
- Поиск сообщений сканирует историю пакетами и не использует полнотекстовый индекс SQLite.
- Realtime-доставка best-effort (без очереди подтверждений).
- Для устойчивости клиент сохраняет fallback polling.
- Нет статуса "доставлено на устройство" как отдельного уровня (есть read/delivered в рамках текущей модели).

## Частые ошибки новичка

1. Проверять ownership сообщения только на фронте.
2. Отдавать вложения без проверки участия в DM.
3. Делать пагинацию offset-ом в чате.
4. Искать только по уже загруженным сообщениям на клиенте.

## Файлы
- `dm.schemas.ts`
- `dm.service.ts`
- `dm.routes.ts`
