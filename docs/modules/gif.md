# Module: GIF (Tenor)

Статус: модуль GIF пока не перенесён в Java backend.

## Назначение
- Поиск GIF через Tenor API.
- Возврат безопасного списка GIF для вставки в ЛС.

## Почему поиск GIF идет через backend, а не напрямую из браузера

- не светим API-ключ Tenor на клиенте;
- можем централизованно контролировать параметры (`limit`, `contentfilter`);
- можно добавить серверные ограничения/кеш без изменений фронта.

## Контракт

### `GET /api/system/gifs/search?q=<query>`
Требует auth.

Ответ:
```json
{
  "gifs": [
    {
      "id": "...",
      "title": "...",
      "previewUrl": "https://...",
      "url": "https://..."
    }
  ],
  "disabled": false,
  "reason": null
}
```

Если `TENOR_API_KEY` не задан:
```json
{
  "gifs": [],
  "disabled": true,
  "reason": "TENOR_API_KEY is not configured on API server"
}
```

## Текущее состояние во фронте
- API-клиент подключен.
- Кнопка GIF-picker в composer временно скрыта.
- Прямые `.gif` ссылки в сообщениях продолжают отображаться как GIF media.

## Диагностика, если GIF "не ищутся"
1. На API-сервере не задан `TENOR_API_KEY`.
2. API-сервер не имеет доступа в интернет к `tenor.googleapis.com`.
3. Неверный/просроченный ключ Tenor.
4. Временная недоступность Tenor API.

## Ограничения MVP
- Нет кеша поисковых результатов.
- Нет истории/трендов GIF.
- Нет fallback-провайдера, если Tenor недоступен.

## Файлы
- `gif.routes.ts`
