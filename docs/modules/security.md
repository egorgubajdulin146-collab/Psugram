# Module: Security

Папка: `apps/api-java/src/main/java/ru/psu/psugram/api`

## Назначение
- Базовая защита API на уровне MVP.
- Хэширование паролей.
- Шифрование чувствительных полей пользователя в БД.
- Базовые browser security headers.
- Настройки CORS через allowlist.

## Важная идея

Безопасность здесь многослойная:
1. authentication (кто ты),
2. authorization (что тебе можно),
3. защита данных at rest,
4. защита браузера заголовками,
5. аккуратная настройка доступа между frontend и API.

Если убрать хотя бы один слой, система заметно слабее.

## Компоненты

#### Пароли
- `PasswordSecurity` добавляет server-side secret (`PSUGRAM_PASSWORD_PEPPER` или `PASSWORD_PEPPER`) перед хэшированием.
- дальше используется `bcrypt`.
- старые bcrypt-хэши без pepper принимаются только для плавной миграции: после успешного входа пароль автоматически перехэшируется уже с pepper.

Почему `pepper` полезен:
- даже если attacker получил только БД, ему сложнее проводить offline атаки без серверного секрета.

#### Auth tokens
- клиент получает случайный bearer token;
- в таблице `auth_tokens` хранится не сам token, а HMAC-SHA256 token hash с `PSUGRAM_TOKEN_PEPPER`;
- если БД утечёт, сохранённые token hash нельзя просто подставить в `Authorization: Bearer ...`.

#### Чувствительные поля пользователя
- `SensitiveStringCrypto` шифрует телефон и номер студенческого билета перед сохранением в БД.
- алгоритм: AES-GCM, ключ берётся из `PSUGRAM_DATA_KEY`;
- старые незашифрованные значения читаются для плавной миграции, а после успешного сохранения становятся `enc:v1:...`.

#### Авторизация API и WebSocket
- REST-запросы используют `Authorization: Bearer <token>`;
- media URL и WebSocket `/ws?token=...` проверяют тот же token hash;
- raw token хранится только у клиента, серверная БД хранит HMAC.

#### Security headers и CORS
- API отвечает с `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Content-Security-Policy`, `Permissions-Policy` и `Cross-Origin-Opener-Policy`;
- HSTS отдаётся Spring Security для HTTPS-запросов, но финально его всё равно нужно держать на reverse proxy;
- CORS больше не открыт на `*`: список origin задаётся через `PSUGRAM_ALLOWED_ORIGINS`;
- H2 console выключена по умолчанию и включается только локально через `SPRING_PROFILES_ACTIVE=dev`.

## Что защищено, а что нет

Защищено:
- пароли в БД не в открытом виде;
- auth tokens в БД не в открытом виде;
- телефон и номер студенческого билета в БД шифруются;
- H2 console не торчит в default/prod-конфигурации;
- браузер получает базовые защитные headers;
- deploy-секреты лежат вне репозитория.

Не защищено (пока):
- end-to-end confidentiality (сервер может читать расшифрованный контент);
- публичные идентификаторы пользователей и чатов не шифруются, потому что используются для связей, поиска и API URL;
- централизованный distributed rate-limit;
- audit log важных действий;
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
