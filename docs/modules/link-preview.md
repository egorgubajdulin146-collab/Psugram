# Module: Link Preview

Папка: `apps/api-java/src/main/java/ru/psu/psugram/api/system/linkpreview`

## Назначение
- Получение базового предпросмотра ссылок из чата.
- Извлечение `title`, `description`, `image`, `siteName`.
- Безопасный fallback `preview: null`, если целевой ресурс не HTML.

## Почему link preview делается на сервере

Если делать это на клиенте напрямую:
- часто упретесь в CORS;
- получите нестабильный результат между браузерами;
- сложнее контролировать таймауты и политику безопасности.

Серверная схема дает единое и контролируемое поведение.

## Контракт

### `GET /api/system/link-preview?url=<encoded_url>`
- Требует auth.
- Поддерживает только `http/https` URL.
- Таймаут запроса к внешнему сайту: 8 секунд.

Ответ:
```json
{
  "preview": {
    "url": "https://example.com/article",
    "title": "Example title",
    "description": "Short description",
    "image": "https://example.com/cover.jpg",
    "siteName": "example.com"
  }
}
```

Если предпросмотр недоступен:
```json
{ "preview": null }
```

## Как это работает

1. Валидируется URL.
2. Разрешаются только `http/https`.
3. Сервер делает fetch с таймаутом.
4. Если контент не `text/html`, возвращает `preview: null`.
5. Если HTML - извлекает `og:*` мета-теги и title.
6. Нормализует image URL в абсолютный.

## Важные решения
- Follow redirects включен (`redirect: "follow"`).
- HTML ограничивается первыми ~500KB для снижения нагрузки.
- Если страница недоступна, возвращается ошибка API, а UI показывает fallback.

## Ограничения MVP
- Нет allow/deny-листов доменов.
- Нет расширенной защиты от SSRF-рисков и приватных диапазонов.
- Нет кеша превью; каждый запрос тянет страницу заново.

## Файлы
- `linkPreview.routes.ts`
