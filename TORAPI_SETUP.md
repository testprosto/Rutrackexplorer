# Настройка TorAPI

## Переменные окружения
- `TORAPI_MIRRORS` — список зеркал через запятую.
- `TORAPI_CUSTOM_URL` — свой базовый URL API (высший приоритет).
- `TORAPI_SEARCH_PATH_TEMPLATE` — шаблон пути поиска с плейсхолдерами `{query}`, `{q}`, `{provider}`.
- `TORAPI_TIMEOUT_MS` — таймаут запроса в миллисекундах (по умолчанию `7000`).
