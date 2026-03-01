# API

Express + SQLite backend для PSUgram MVP.

## Роль API в проекте

API - центральный слой бизнес-логики:
- проверяет права доступа;
- валидирует входные данные;
- шифрует/дешифрует контент;
- управляет хранилищем и аудитом;
- отдает единые контракты фронтенду.

## Что внутри
- `src/modules/auth` - register/login/me
- `src/modules/users` - поиск пользователей, block/unblock
- `src/modules/dm` - ЛС, сообщения, вложения, реакции, reply, поиск
- `src/modules/emoji` - системные эмодзи
- `src/modules/gif` - Tenor GIF search API
- `src/modules/link-preview` - preview карточки ссылок
- `src/shared/realtime` - WebSocket hub (`/ws`, dm/users/typing events)
- `src/shared` - auth middleware, rate limit, crypto, audit
- `src/db` - SQLite client + миграции

## Документация
- `/Users/heca/Documents/Psugram/docs/how-chat-works.md`
- `/Users/heca/Documents/Psugram/docs/modules/auth.md`
- `/Users/heca/Documents/Psugram/docs/modules/users.md`
- `/Users/heca/Documents/Psugram/docs/modules/dm.md`
- `/Users/heca/Documents/Psugram/docs/modules/emoji.md`
- `/Users/heca/Documents/Psugram/docs/modules/gif.md`
- `/Users/heca/Documents/Psugram/docs/modules/link-preview.md`
- `/Users/heca/Documents/Psugram/docs/modules/realtime.md`
- `/Users/heca/Documents/Psugram/docs/modules/security.md`
- `/Users/heca/Documents/Psugram/docs/modules/database.md`
- `/Users/heca/Documents/Psugram/docs/modules/deployment.md`

## Запуск (из корня монорепо)
- dev: `npm run dev`
- build: `npm run build --workspace @psugram/api`
- start: `npm run start`
