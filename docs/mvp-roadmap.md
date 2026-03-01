# MVP Roadmap

## Product goal
Собрать стабильный веб-MVP личных сообщений в стиле PSUgram, пригодный для публичного HTTP-доступа и дальнейшего перехода на HTTPS/WebSocket.

## Учебная цель для команды

Помимо фич, проект используется как учебный:
- понимать, зачем нужны API-контракты, а не "хаотичные запросы";
- уметь объяснить, почему в чатах нужна cursor pagination;
- понимать разницу между шифрованием at-rest и end-to-end;
- уметь развернуть сервис через reverse proxy и диагностировать `Failed to fetch`.

Основной учебный документ: `docs/how-chat-works.md`.

## Текущий этап

### MVP ядро (выполнено)
- auth без email;
- генерация `login#xxxxx`;
- поиск пользователей и открытие ЛС;
- DM сообщения: text/gif/attachment/image/voice/video_note;
- read-receipts, online/offline;
- блокировки, удаление сообщений и удаление чата;
- reply и реакции;
- поиск по всему диалогу с курсорной пагинацией;
- история сообщений с автодогрузкой вверх;
- шифрование сообщений/вложений, хэширование паролей;
- предупреждение о безопасности на login/register.
- realtime foundation: WebSocket события `dm.updated/users.updated/typing`;
- unread counters в списке диалогов;
- профиль пользователя: обновление displayName и смена пароля.

## Следующая итерация

### M5. Stability + quality
- базовые интеграционные тесты API-контрактов;
- smoke e2e сценарий: register -> open dm -> send media -> reply -> reaction;
- улучшение обработки ошибок сети/таймаутов во фронте;
- финальный UX-polish mobile layout.

### M6. Realtime hardening
- снизить зависимость от polling, оставить его только как fallback;
- добавить delivery ack/replay для более надежного realtime;
- подготовить pub/sub слой для multi-instance API.

### M7. Production hardening
- HTTPS (Let's Encrypt);
- лимиты и storage policy для вложений;
- централизованный rate limit (Redis), если несколько инстансов API;
- backup/restore стратегия для БД.

## Work split for 2 developers

### Developer A (vibe-coder)
1. UI/UX polish (`apps/web/src/styles`, `apps/web/src/features/chat`).
2. Mobile-first адаптация сложных блоков (поиск, composer, media previews).
3. Финальные интерфейсные сценарии: onboarding, empty states, transitions.

### Developer B (manual + AI)
1. API стабильность и тесты (`apps/api/src/modules/*`).
2. Безопасность и эксплуатация (`apps/api/src/shared`, `docs/modules/deployment.md`).
3. Миграции/производительность SQLite и развитие realtime до production-grade.

## Definition of done (для текущей версии)
1. Можно зарегистрировать 2 аккаунта и войти в каждый.
2. Можно найти пользователя по `login#xxxxx` и открыть ЛС.
3. Можно отправлять текст, файлы, картинки из буфера, voice/video note.
4. Работают reply, реакции, read receipts, удаление/редактирование своих сообщений.
5. Поиск находит сообщения по всей истории диалога, включая старые страницы.
6. На мобильном устройстве интерфейс остается рабочим для ключевых DM-сценариев.
