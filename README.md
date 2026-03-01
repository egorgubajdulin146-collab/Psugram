# Discord Web Clone MVP

Веб-MVP чатов в стиле Discord с фокусом на личные сообщения (без серверов и звонков).

## Текущий статус

Сейчас реализован полный базовый DM-флоу:
- регистрация и вход без email;
- пользовательский тег `login#xxxxx`;
- поиск пользователей по тегу и префиксу логина;
- создание/открытие ЛС;
- отправка текста, GIF-ссылок и файлов до 15MB;
- `Ctrl+V` вставка изображений;
- голосовые сообщения и видео-кружки (до 1 минуты);
- предпросмотр вложений до отправки + удаление из очереди;
- read-receipts (`Доставлено/Прочитано`), online/offline;
- reply на сообщение (свайп влево или меню `...`);
- реакции на сообщения;
- редактирование и удаление своих сообщений;
- удаление диалога, блокировка/разблокировка пользователя;
- поиск по сообщениям по всему диалогу с курсорной пагинацией;
- пагинация истории сообщений с автодогрузкой при скролле вверх;
- realtime-синхронизация через WebSocket (`dm.updated`, `users.updated`, `typing`) + fallback polling;
- счетчик непрочитанных сообщений в списке ЛС;
- автопревью изображений по URL и link preview для обычных ссылок;
- полноэкранный просмотр загруженных изображений;
- светлая/темная тема и локальные черновики по диалогам;
- шифрование текстовых/GIF сообщений и файловых вложений на сервере;
- rate limit и audit trail.

## Архитектура

- `apps/api` - Express API + SQLite (`better-sqlite3`)
- `apps/web` - React + Vite
- `docs/modules` - документация по каждому модулю
- `docs/mvp-roadmap.md` - roadmap

## Как работает чат (кратко)

1. Клиент отправляет `register/login` и получает JWT.
2. JWT хранится в `localStorage` и отправляется в `Authorization` для API-запросов.
3. При каждом авторизованном запросе backend валидирует токен и обновляет `last_seen_at`.
4. Пользователь ищет другого пользователя (`/api/users/search`) и открывает DM (`/api/dms/open`).
5. При отправке сообщения API проверяет членство в DM, блокировки, валидирует payload и сохраняет сообщение.
6. Текст/GIF сохраняются в БД в зашифрованном виде, вложения - на диск в зашифрованном виде.
7. Клиент получает историю сообщений страницами (cursor pagination), начиная с новых.
8. Клиент подключает WebSocket `/ws` (JWT в query) и получает push-события по диалогам.
9. Для отказоустойчивости остается fallback polling каждые 5 секунд.

Подробный разбор: `docs/how-chat-works.md`.

## Для начинающего разработчика: с чего читать

Рекомендуемый порядок:
1. `docs/how-chat-works.md`
2. `docs/modules/auth.md`
3. `docs/modules/dm.md`
4. `docs/modules/frontend.md`
5. `docs/modules/realtime.md`
6. `docs/modules/database.md`
7. `docs/modules/security.md`
8. `docs/modules/deployment.md`

## Зачем нужны ключевые технические решения

- API:
  - отделяет клиент от данных;
  - централизует валидацию и правила доступа;
  - позволяет менять фронт без переписывания бизнес-логики.

- Пагинация:
  - защищает от загрузки всей истории сразу;
  - ускоряет рендер и снижает трафик;
  - позволяет стабильно работать на мобильных и слабых устройствах.

- Шифрование на сервере:
  - даже при компрометации дампа БД/файлов контент не читается "как есть";
  - снижает риск утечки чувствительных данных в сыром виде.

- Rate limit:
  - ограничивает brute-force на auth;
  - защищает от спама и DDOS-подобной нагрузки на отправку.

- Audit logs:
  - помогают разбирать инциденты;
  - дают след действий пользователей (кто, что, когда сделал).

## Быстрый старт (локально)

Требования:
- Node.js 20+
- npm 10+

Шаги:
1. `npm install`
2. `cp apps/api/.env.example apps/api/.env`
3. `cp apps/web/.env.example apps/web/.env`
4. Для локалки в `apps/web/.env` укажите `VITE_API_URL=http://localhost:4000`
5. `npm run dev`
6. Откройте `http://localhost:5173`

## Продакшен по HTTP (через SSH)

1. На сервере подготовьте `.env`:
- `apps/api/.env`: `JWT_SECRET`, `WEB_ORIGIN`, `PASSWORD_PEPPER`, `MESSAGE_ENCRYPTION_SECRET`, `ATTACHMENT_ENCRYPTION_SECRET`, `UPLOAD_DIR` и т.д.
- `apps/web/.env`: оставьте `VITE_API_URL=` (пусто), если фронт и API работают через один домен и `/api` прокси.

2. Сборка и запуск:
- `npm run build`
- `npm run start`

3. В Nginx (или другом reverse proxy):
- раздавайте `apps/web/dist` как статику;
- проксируйте `/api`, `/health` и `/ws` на API (`127.0.0.1:4000`).

Подробности: `docs/modules/deployment.md`.

## API overview

Auth:
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `PATCH /api/auth/me`

Users:
- `GET /api/users/search?q=`
- `POST /api/users/:userId/block`
- `DELETE /api/users/:userId/block`

DM:
- `POST /api/dms/open`
- `GET /api/dms`
- `GET /api/dms/:dmId/messages`
- `POST /api/dms/:dmId/messages`
- `PATCH /api/dms/:dmId/messages/:messageId`
- `DELETE /api/dms/:dmId/messages/:messageId`
- `POST /api/dms/:dmId/messages/:messageId/reactions/toggle`
- `GET /api/dms/:dmId/messages/search?q=`
- `POST /api/dms/:dmId/attachments`
- `GET /api/dms/attachments/:attachmentId/download`
- `DELETE /api/dms/:dmId`

System:
- `GET /api/system/emojis`
- `GET /api/system/gifs/search?q=`
- `GET /api/system/link-preview?url=`

Realtime:
- `WS /ws?token=<jwt>`

## Важные ограничения MVP

- Это не production-ready мессенджер.
- Нет end-to-end encryption: сервер может расшифровать контент.
- WebSocket слой best-effort: при разрыве клиент переподключается и использует fallback polling.
- In-memory rate limit не разделяется между несколькими API-инстансами.
- GIF picker API готов, но кнопка GIF-поиска во фронте временно скрыта.
- Для стабильной записи камеры/микрофона на мобильных нужен HTTPS (или localhost).

## Документация

- `docs/how-chat-works.md`
- `docs/mvp-roadmap.md`
- `docs/modules/auth.md`
- `docs/modules/users.md`
- `docs/modules/dm.md`
- `docs/modules/frontend.md`
- `docs/modules/database.md`
- `docs/modules/security.md`
- `docs/modules/emoji.md`
- `docs/modules/gif.md`
- `docs/modules/link-preview.md`
- `docs/modules/realtime.md`
- `docs/modules/deployment.md`

## Роли команды (2 разработчика)

1. Разработчик A (vibe-coder)
- UI/UX, дизайн, micro-interactions, mobile polish.
- Прототипы новых экранов и user-flow.

2. Разработчик B (код + нейронки)
- API, БД, безопасность, деплой и эксплуатация.
- Контракты API, миграции, тестирование и интеграции.
