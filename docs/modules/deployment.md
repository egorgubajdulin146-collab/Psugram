# Module: Deployment (Java API + React)

## Цель

Развернуть PSUgram на сервере так, чтобы frontend отдавался как статические файлы, а все запросы `/api` проксировались в Java Spring Boot backend.

## 1. Требования к серверу

- Java 21+.
- PM2 для постоянного запуска Java backend.
- Nginx или другой reverse proxy.

Maven, Node.js и npm нужны в GitHub Actions, но production-сервер больше не собирает проект сам.

## 2. Подготовка проекта вручную

```bash
cd /opt/psugram
git pull
npm install
npm run build
```

Frontend собирается в `apps/web/dist`.

В автоматическом деплое GitHub Actions уже собирает `apps/web/dist` и `apps/api-java/target/psugram-api-java-0.1.0.jar`, после чего копирует на сервер только готовые артефакты.

## 3. Запуск backend

Для разработки:

```bash
mvn -f apps/api-java/pom.xml spring-boot:run
```

Если нужна H2 console локально, запускай backend с dev-профилем:

```bash
SPRING_PROFILES_ACTIVE=dev mvn -f apps/api-java/pom.xml spring-boot:run
```

Проверка:

```bash
curl http://127.0.0.1:8080/api/health
```

Для постоянного процесса на сервере сейчас используется PM2:

```bash
pm2 start java --name psugram-api -- -jar apps/api-java/target/psugram-api-java-0.1.0.jar
pm2 save
```

## 4. Настройка frontend

Если frontend и backend живут на одном домене, в production можно оставить:

```env
VITE_API_URL=
```

Тогда браузер будет ходить в `/api`, а Nginx проксирует эти запросы на `127.0.0.1:8080`.

Для локальной разработки используется:

```env
VITE_API_URL=http://localhost:8080
```

## 5. Nginx минимум

```nginx
server {
  listen 80;
  server_name your-domain.example;

  root /opt/psugram/apps/web/dist;
  index index.html;

  location /api/ {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }

  location / {
    try_files $uri /index.html;
  }
}
```

## 6. Важные ограничения HTTP

- Запись голосовых и кружков в браузере стабильно работает на `localhost` или HTTPS.
- Для доступа с телефона и других устройств нужен HTTPS, иначе браузер может заблокировать камеру/микрофон.
- Перед публичной сдачей лучше включить TLS через Let's Encrypt.

## 7. Следующие шаги для production

- PostgreSQL вместо локальной H2.
- `systemd` unit для Java backend.
- HTTPS + HSTS на reverse proxy.
- `PSUGRAM_ALLOWED_ORIGINS` со списком разрешённых frontend origin, если API и frontend открыты на разных доменах.
- Резервные копии БД.
- Логи и мониторинг состояния API.

## 8. Системные администраторы

Админ-панель доступна только авторизованным пользователям, которые совпали хотя бы с одним правилом:

```env
PSUGRAM_SYSTEM_ADMIN_USER_IDS=uuid-1,uuid-2
PSUGRAM_SYSTEM_ADMIN_HANDLES=psuadm7q9x2k4v8r,@another_admin
PSUGRAM_SYSTEM_ADMIN_PHONES=+79991112200,+79990000000
PSUGRAM_SYSTEM_ADMIN_IPS=10.12.10.238,217.60.10.222
```

Номер `+79526542272` добавлен в backend как проектный системный администратор.
Переменная `PSUGRAM_SYSTEM_ADMIN_PHONES` используется для дополнительных админов и не отключает этот номер.

Для `PSUGRAM_SYSTEM_ADMIN_IPS` пользователь всё равно должен войти в аккаунт. На production backend должен слушать только локальный адрес:

```env
SERVER_ADDRESS=127.0.0.1
```
