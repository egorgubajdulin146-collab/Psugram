# Module: Deployment (SSH + HTTP)

## Цель
Развернуть сервис на сервере по HTTP (без HTTPS на текущем шаге).

## Почему деплой описан отдельно

Для начинающего разработчика деплой часто самая "магическая" часть.
Этот документ объясняет не только команды, но и причины:
- почему frontend и API лучше соединять через reverse proxy;
- почему важно правильно настроить `WEB_ORIGIN`;
- почему `Failed to fetch` почти всегда конфиг, а не "сломанный React".

## 1. Подготовка сервера

- Установить Node.js 20+ и npm.
- Установить Nginx (или Caddy/Apache).
- Подготовить рабочую папку, например `/opt/discord-web-mvp`.

## 2. Деплой кода

```bash
ssh user@server
cd /opt/discord-web-mvp
# git clone/pull
npm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

## 3. Настроить `apps/api/.env`

Обязательные параметры:
- `JWT_SECRET`
- `WEB_ORIGIN` (список origin через запятую)
- `PASSWORD_PEPPER`
- `MESSAGE_ENCRYPTION_SECRET`
- `ATTACHMENT_ENCRYPTION_SECRET`

Полезные параметры:
- `PORT` (обычно 4000)
- `UPLOAD_DIR`
- `MAX_ATTACHMENT_MB` (по умолчанию 15)
- `DB_PATH`
- `ONLINE_WINDOW_SECONDS`
- `TENOR_API_KEY` (для GIF API)

Важно:
- папка `UPLOAD_DIR` должна быть доступна на запись процессу API;
- для домена можно указать, например:
  - `WEB_ORIGIN=http://discord.gubaydulin.xyz`

## 4. Настроить `apps/web/.env`

Если API проксируется через тот же домен в `/api`, оставьте:
```env
VITE_API_URL=
```

Если API отдельным хостом/портом:
```env
VITE_API_URL=http://YOUR_HOST_OR_IP:4000
```

Почему same-origin через `/api` обычно лучше:
- меньше проблем с CORS;
- проще настроить клиент;
- удобнее перейти на HTTPS позже.

## 5. Сборка и запуск

```bash
npm run build
npm run start
```

Для постоянного процесса используйте `pm2` или systemd.

Пример `pm2`:
```bash
npm i -g pm2
pm2 start npm --name discord-api -- run start
pm2 save
pm2 startup
```

## 6. Nginx конфиг (минимум)

```nginx
server {
  listen 80;
  server_name discord.gubaydulin.xyz;
  client_max_body_size 20m;

  root /opt/discord-web-mvp/apps/web/dist;
  index index.html;

  location /api/ {
    proxy_pass http://127.0.0.1:4000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }

  location /ws {
    proxy_pass http://127.0.0.1:4000/ws;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
  }

  location /health {
    proxy_pass http://127.0.0.1:4000/health;
  }

  location / {
    try_files $uri /index.html;
  }
}
```

## 7. Troubleshooting: `Failed to fetch`

Проверьте по шагам:
1. В прод-сборке фронта не должен остаться `VITE_API_URL=http://localhost:4000`.
2. Если используете same-origin `/api`, `VITE_API_URL` должен быть пустым, затем нужен `npm run build`.
3. `WEB_ORIGIN` в API должен включать фактический origin фронта (например `http://discord.gubaydulin.xyz`).
4. Nginx должен проксировать `/api` на API-процесс.
5. Для realtime Nginx должен проксировать `/ws` с `Upgrade/Connection`.
6. После правок перезапустить API и веб-сервер.

Практика:
- сначала проверьте `http://your-domain/health` и `http://your-domain/api/...` руками через браузер/curl.

## 8. Ограничения HTTP режима

- На мобильных браузерах `getUserMedia` чаще всего требует HTTPS (кроме localhost).
- Для стабильной записи voice/video на реальных устройствах нужен HTTPS.
- Перед массовым доступом пользователей рекомендуется включить TLS (Let's Encrypt).

## 9. Что улучшать после MVP

1. HTTPS + HSTS.
2. PM2/systemd unit с restart policy и лог-ротацией.
3. Бэкап SQLite по расписанию.
4. Мониторинг uptime и ошибок API.
5. При росте нагрузки - переход на Postgres и распределенный rate limit.
