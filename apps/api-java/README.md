# PSUgram Java API

`apps/api-java` — основной backend PSUgram на Java + Spring Boot.

## Почему backend на Java

Проект будет развиваться как учебный backend-проект на Java, чтобы код был понятнее тому, кто изучает Java и хочет дальше работать backend-разработчиком.

## Стек

- Java 21+
- Spring Boot 3
- Spring Web
- Spring Security
- Spring Data JPA
- Spring WebSocket dependency добавлен на будущее
- H2 для локальной разработки
- PostgreSQL dependency добавлен на следующий этап
- Maven

## Запуск

Из папки `apps/api-java`:

```bash
mvn spring-boot:run
```

Проверка:

```bash
curl http://localhost:8080/api/health
```

## Тесты

```bash
mvn test
```

## Структура модулей

- `auth` — регистрация, вход, токены, текущий пользователь.
- `auth/PasswordSecurity.java` и `auth/TokenSecurity.java` — pepper для паролей и HMAC-хэширование auth tokens.
- `auth/SensitiveStringCrypto.java` — AES-GCM шифрование телефона и студенческого билета в БД.
- `profile` — изменение имени, ID и верификация по студенческому билету.
- `users` — поиск пользователей и просмотр профиля другого пользователя.
- `chat` — создание чатов и групп, список чатов, проверка доступа.
- `group` — действия с группами, сейчас есть удаление группы.
- `message` — отправка, список, редактирование, удаление, пересылка и поиск сообщений.
- `realtime` — WebSocket `/ws` для событий обновления чатов.
- `system/emoji` — список emoji для клиента.
- `system/linkpreview` — базовый предпросмотр ссылок.
- `shared` — общие ошибки и health endpoint.
- `config` — настройки Spring Security и общие Bean-ы.

## Что уже работает

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `PATCH /api/auth/me`
- `GET /api/profile/me`
- `PATCH /api/profile/me`
- `GET /api/users/search?q=`
- `GET /api/users/{userId}/profile`
- `GET /api/chats`
- `POST /api/chats`
- `DELETE /api/groups/{groupId}`
- `GET /api/messages/chat/{chatId}`
- `GET /api/messages/chat/{chatId}/search?q=`
- `POST /api/messages/chat/{chatId}`
- `POST /api/messages/chat/{chatId}/attachments`
- `GET /api/messages/{messageId}/attachment?token=`
- `PATCH /api/messages/{messageId}`
- `DELETE /api/messages/{messageId}`
- `POST /api/messages/{messageId}/forward`
- `POST /api/messages/{messageId}/pin/toggle`
- `POST /api/messages/{messageId}/reactions/toggle`
- `WS /ws?token=<token>`
- `GET /api/system/emojis`
- `GET /api/system/link-preview?url=`

## Что ещё надо перенести

- звонки;
- полноценные роли и права в группах;
- PostgreSQL-конфигурацию для сервера;
- нормальный JWT/security filter.

## Как читать код

1. `PsugramApiJavaApplication.java` — точка входа Spring Boot.
2. `auth/AuthController.java` — пример простого REST controller.
3. `auth/AuthService.java` — пример бизнес-логики.
4. `auth/UserAccount.java` — пример JPA entity, то есть таблицы в базе.
5. `chat/ChatService.java` — пример проверки доступа через участника чата.
6. `message/MessageService.java` — логика сообщений.
7. `shared/error/RestExceptionHandler.java` — единый формат ошибок.

## Почему VS Code может подсвечивать жёлтым

Если Java Extension Pack ещё индексирует Maven-проект, часть файлов может быть жёлтой. Это не всегда ошибка кода.

Проверка простая: если `mvn test` проходит, проект собирается нормально.

Если жёлтое не пропадает:

1. открой именно папку проекта `/Users/egor/Desktop/Project/Psugram`;
2. дождись `Java: Ready` внизу VS Code;
3. выполни `Java: Clean Java Language Server Workspace`;
4. проверь, что Maven видит `apps/api-java/pom.xml`.
