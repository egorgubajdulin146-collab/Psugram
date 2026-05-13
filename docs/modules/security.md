# Module: Security

Папка: `apps/api-java/src/main/java/ru/psu/psugram/api/config` и `apps/api-java/src/main/java/ru/psu/psugram/api/shared`

## Назначение
- Базовая защита API на уровне MVP.
- Хэширование паролей.
- Шифрование сообщений и файловых вложений.
- Ограничение флуда через rate limit.
- Аудит ключевых действий.

## Важная идея

Безопасность здесь многослойная:
1. authentication (кто ты),
2. authorization (что тебе можно),
3. защита данных at rest,
4. защита от abuse,
5. наблюдаемость через audit.

Если убрать хотя бы один слой, система заметно слабее.

## Компоненты

### `utils/crypto.ts`

#### Пароли
- `withPasswordPepper(password)` добавляет server-side secret (`PASSWORD_PEPPER`) перед хэшированием.
- дальше используется `bcrypt`.

Почему `pepper` полезен:
- даже если attacker получил только БД, ему сложнее проводить offline атаки без серверного секрета.

#### Сообщения
- `encryptMessageContent` / `decryptMessageContent`.
- Алгоритм: `AES-256-GCM`.
- Формат: `enc:v1:<iv>:<tag>:<ciphertext>`.

Почему GCM:
- не только шифрует, но и проверяет целостность (auth tag).

#### Вложения
- `encryptAttachmentBuffer` / `decryptAttachmentBuffer`.
- Тоже `AES-256-GCM`, но в бинарном контейнере с magic-префиксом.

Почему отдельный ключ для вложений:
- разделение ключей снижает blast radius при компрометации одного секрета.

### `middleware/auth.ts`
- JWT авторизация через `Authorization: Bearer ...`.
- Поддержка query-токена (`?token=...`) для media URL.
- На каждом авторизованном запросе обновляет `last_seen_at`.

Почему это важно:
- единая точка проверки доступа;
- меньше шансов забыть проверку в конкретном роуте.

Дополнительно:
- WebSocket слой использует ту же JWT-проверку при подключении к `/ws`.

### `middleware/rateLimit.ts`
In-memory limiter для endpoint-ов:
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/dms/:dmId/messages`
- `POST /api/dms/:dmId/attachments`

При превышении возвращает `429` + `Retry-After`.

Почему rate limit обязателен даже в MVP:
- защита от перебора паролей;
- снижение флуда и злоупотреблений;
- защита сервера от простых DoS-шаблонов.

### `utils/audit.ts`
Запись событий в `audit_logs`.

Сейчас логируются:
- `auth.register`, `auth.login`, `auth.profile.update`
- `users.block`, `users.unblock`
- `dm.message.send`, `dm.attachment.send`, `dm.message.edit`, `dm.message.delete`
- `dm.message.reaction.toggle`
- `dm.conversation.delete`

Зачем audit нужен новичку понимать:
- это не "лишние логи";
- это база для расследований и поддержки пользователей.

## Что защищено, а что нет

Защищено:
- пароли в БД не в открытом виде;
- контент сообщений и вложений в хранилище зашифрован;
- есть базовая защита от brute-force/спама.

Не защищено (пока):
- end-to-end confidentiality (сервер может читать расшифрованный контент);
- централизованный distributed rate-limit;
- полноценная secret rotation и key management.

## Ограничения MVP
- Это не end-to-end encryption: сервер может расшифровать контент.
- Нет KMS/ротации ключей, секреты берутся из env.
- Rate limit не распределенный (не синхронизируется между инстансами).
- Нет edge WAF/бот-защиты.

## Частые ошибки новичка

1. Хэшировать пароль обычным SHA256 без salt/pepper/work factor.
2. Считать, что HTTPS полностью заменяет шифрование данных в хранилище.
3. Не логировать критические действия.
4. Использовать один и тот же секрет для всего подряд.
