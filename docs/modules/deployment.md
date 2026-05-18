# Module: Deployment (Java API + React)

## Цель

Развернуть PSUgram на сервере так, чтобы frontend отдавался как статические файлы, а все запросы `/api` проксировались в Java Spring Boot backend.

## 1. Требования к серверу

- Java 21+.
- Maven.
- Node.js 20+ и npm для сборки frontend.
- Nginx или другой reverse proxy.

## 2. Подготовка проекта

```bash
cd /opt/psugram
git pull
npm install
npm run build
```

Frontend собирается в `apps/web/dist`.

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

Для постоянного процесса на сервере лучше завести `systemd` unit, который запускает Java API и перезапускает его при падении.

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
