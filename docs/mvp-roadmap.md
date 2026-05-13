# MVP Roadmap

## Product goal
Собрать стабильный веб-MVP учебного мессенджера PSUgram, пригодный для локальной демонстрации и дальнейшего развёртывания на сервере с HTTPS.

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
- сообщения: text, reply, reactions, pin, edit/delete/forward;
- блокировки, удаление сообщений и удаление чата;
- reply и реакции;
- предупреждение о безопасности на login/register.
- профиль пользователя: обновление displayName и смена пароля.
- запись голосовых и кружков на frontend с возможностью отмены.

## Следующая итерация

### M5. Stability + quality
- базовые интеграционные тесты API-контрактов;
- smoke e2e сценарий: register -> open chat -> send text -> reply -> reaction;
- улучшение обработки ошибок сети/таймаутов во фронте;
- финальный UX-polish mobile layout.

### M6. Media + realtime
- добавить серверное хранение файлов, голосовых и кружков;
- добавить WebSocket realtime для сообщений, typing и обновления списка чатов;
- оставить polling только как fallback.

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
1. API стабильность и тесты (`apps/api-java/src/main/java`).
2. Безопасность и эксплуатация (`apps/api-java/src/main/java/ru/psu/psugram/api/config`, `docs/modules/deployment.md`).
3. Переход с H2 на PostgreSQL и развитие realtime до production-grade.

## Definition of done (для текущей версии)
1. Можно зарегистрировать 2 аккаунта и войти в каждый.
2. Можно найти пользователя и открыть личный чат.
3. Можно отправлять текстовые сообщения.
4. Работают reply, реакции, закрепление, удаление/редактирование своих сообщений.
5. Поиск находит сообщения в диалоге.
6. На мобильном устройстве интерфейс остается рабочим для ключевых сценариев.
