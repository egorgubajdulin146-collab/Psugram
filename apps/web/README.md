# Web

React + Vite frontend для Discord Web Clone MVP.

## Роль frontend в проекте

Frontend отвечает за UX и orchestration пользовательского потока:
- auth формы;
- поиск и навигация по диалогам;
- рендер сообщений разных типов;
- composer, upload queue, запись voice/video;
- пагинация/поиск/реакции/reply.

## Что внутри
- auth экран с предупреждением о безопасности;
- поиск пользователей и список диалогов;
- чат с пагинацией, поиском, reply, реакциями;
- realtime-обновления DM/typing через WebSocket + fallback polling;
- composer с emoji, файлами, voice/video записью;
- предпросмотр вложений перед отправкой;
- fullscreen просмотр изображений;
- mobile адаптация + light/dark тема.

## Документация
- `/Users/heca/Documents/Discord/docs/how-chat-works.md`
- `/Users/heca/Documents/Discord/docs/modules/frontend.md`
- `/Users/heca/Documents/Discord/docs/modules/emoji.md`
- `/Users/heca/Documents/Discord/docs/modules/gif.md`
- `/Users/heca/Documents/Discord/docs/modules/link-preview.md`
- `/Users/heca/Documents/Discord/docs/modules/realtime.md`

## Запуск (из корня монорепо)
- dev: `npm run dev`
- build: `npm run build --workspace @discord-clone/web`
