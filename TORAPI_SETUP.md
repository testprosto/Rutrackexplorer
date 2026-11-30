# Подключение TorAPI 0.5.2

Приложение уже использует реальные endpoint'ы из переданной OpenAPI-схемы:

- `GET /api/search/title/all?query=...&page=0&year=0&format=0` — поиск сразу по четырём трекерам.
- `GET /api/search/id/{rutracker|kinozal|rutor|nonameclub}?query={id}` — подробности и файлы раздачи.
- Для поиска по отдельному трекеру доступны `GET /api/search/title/{provider}`.
- Категории источников: `GET /api/get/category/{provider}`.

По умолчанию backend последовательно проверяет эти хосты из Swagger:

1. https://torapi.vercel.app
2. https://toruapi.vercel.app
3. https://rutorapi.vercel.app

Если публичные хосты ограничены (например, HTTP 402), разверните собственный экземпляр https://github.com/Lifailon/TorAPI и в Vercel проекта RuTracker Explorer добавьте Environment Variable:

`TORAPI_BASE_URL=https://адрес-вашего-torapi.vercel.app`

После изменения переменной выполните Redeploy. Не добавляйте `/api` в конец значения.

Важно: схема TorAPI 0.5.2 не описывает автора, дату регистрации и стаж автора в результатах title search. Поэтому интерфейс не должен выдумывать эти значения. Подробные ответы по ID содержат список файлов, magnet/hash и разные метаданные, в зависимости от трекера.
