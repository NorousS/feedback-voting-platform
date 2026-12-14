# Архитектура FeedbackHub V2

## Компоненты

Браузер React → HTTP API Express → SQLite (`backend/data/feedback.sqlite`).
Клиент, API и библиотека UI остаются отдельными npm workspaces.
Требуется Node.js 24+; `.nvmrc` содержит `24`, а точное дерево зависимостей закреплено в `package-lock.json`.
Библиотека `@feedback/ui` поставляет Button, Panel, PageTitle, StatCard и BarChart.
`BarChart` принимает массив `{ label: string, value: number }`, рассчитывает доли,
показывает значения и округлённые проценты. Пустые данные и нулевые значения обработаны;
доступность обеспечивают подписанные `figure` и `meter`. Страница результатов
импортирует компонент из библиотеки. Внешняя библиотека диаграмм не используется.

`backend/src/index.ts` открывает файл БД и передаёт хранилище в `createApp`.
`backend/src/data/store.ts` создаёт схему, выполняет параметризованные SQL-запросы
и возвращает объекты прежнего API. `seeds.ts` содержит два стартовых опроса.
Тесты используют отдельные SQLite-базы `:memory:` или временный файл.

## Таблицы SQLite

| Таблица | Поля и связи |
|---|---|
| surveys | id, title, description |
| choices | id, survey_id → surveys.id, text, votes, position |
| feedback | id, name, message, createdAt |
| users | id, уникальный username без учёта регистра, salt, passwordHash |
| sessions | хеш id сессии, user_id → users.id, expires_at |

`foreign_keys=ON` обеспечивает связи, WAL используется для журналирования.
Создание опроса с вариантами выполняется в транзакции. Голос прибавляется одним SQL UPDATE,
который одновременно проверяет принадлежность варианта опросу.
Схема имеет `PRAGMA user_version=1`: демонстрационные опросы создаются однократно.

## Регистрация и вход

1. Регистрация принимает логин и пароль, проверяет формат и занятость логина.
2. scrypt вычисляет хеш пароля с отдельной случайной солью.
3. Сервер создаёт сессию в SQLite и выдаёт случайный идентификатор в HttpOnly cookie.
4. Последующие запросы автоматически передают cookie. Сервер ищет её SHA-256 в sessions
   и проверяет срок действия. Клиент получает только id и логин пользователя.
5. Выход удаляет сессию из SQLite и cookie из браузера. JWT и localStorage для входа не используются.

AuthProvider восстанавливает пользователя через `/api/auth/me` при открытии приложения.
RequireAuth закрывает формы создания опроса, голосования и отзывов от гостя.
На API эти действия независимо защищены серверной проверкой сессии.
Если срок сессии истёк, ответ 401 возвращает посетителя на страницу входа.

## Маршруты API

| Метод | Путь | Доступ |
|---|---|---|
| GET | /api/health | Все |
| GET | /api/auth/me | Все; user=null для гостя |
| POST | /api/auth/register | Все |
| POST | /api/auth/login | Все |
| POST | /api/auth/logout | Все; удаление текущей сессии |
| GET | /api/surveys | Все |
| GET | /api/surveys/:id | Все |
| GET | /api/surveys/:id/results | Все |
| POST | /api/surveys | После входа |
| POST | /api/surveys/:id/votes | После входа |
| POST | /api/feedback | После входа |
| GET | /api/feedback | После входа; список от новых к старым |

Успех создания: 201; неверный ввод: 400; отсутствие сессии: 401;
запрос с чужим Origin: 403; отсутствующий опрос: 404; занятый логин: 409.

## Объём реализации

Сохраняются опросы, варианты и их счётчики, отзывы, аккаунты и сессии.
Отдельные записи голосов и запрет повторного участия не добавлены.
Имя в отзыве — подпись, а не отдельная учётная запись.
Отзывы доступны вошедшим пользователям под формой отправки, от новых к старым.
При отправке новая запись сразу добавляется в список, при обновлении загружается из SQLite.
Текст выводится средствами React без интерпретации HTML.
Управления собственными опросами, ролей, экспорта и восстановления пароля пока нет.

## Используемые библиотеки и инструменты

Новые npm-зависимости для SQLite, входа и списка отзывов не добавлены.
`node:sqlite` и `node:crypto` входят в Node.js. Фактические версии зафиксированы в package-lock.json.

| Пакет | Ограничение версии в package.json | Где используется |
|---|---|---|
| @eslint/js | 9.39.1 | корень |
| @feedback/ui | 0.1.0 | frontend |
| @testing-library/jest-dom | 6.9.1 | frontend, ui-library |
| @testing-library/react | 16.3.0 | frontend, ui-library |
| @types/express | 5.0.6 | backend |
| @types/node | ^26.6.11 | backend |
| @types/react | 19.3.0 | frontend, ui-library |
| @types/react-dom | 19.3.0 | frontend |
| @types/supertest | 6.0.2 | backend |
| @vitejs/plugin-react | 6.2.1 | frontend |
| @vitest/coverage-v8 | 5.1.1 | frontend, backend, ui-library |
| concurrently | 9.2.1 | корень |
| eslint | 9.39.1 | корень |
| eslint-plugin-import | ^2.32.0 | корень |
| eslint-plugin-react | ^7.37.5 | корень |
| eslint-plugin-react-hooks | ^7.1.1 | корень |
| eslint-plugin-react-refresh | ^0.5.8 | корень |
| express | 5.3.0 | backend |
| globals | ^17.14.0 | корень |
| jsdom | 27.0.1 | frontend, ui-library |
| react | 19.3.1 | frontend, ui-library |
| react-dom | 19.3.1 | frontend, ui-library |
| react-router-dom | 7.18.6 | frontend |
| supertest | 7.1.3 | backend |
| tsx | 4.20.6 | backend |
| typescript | 5.9.3 | корень |
| typescript-eslint | 8.73.0 | корень |
| vite | 8.2.6 | frontend |
| vitest | 5.1.1 | frontend, backend, ui-library |

## Страницы и доступ

| Маршрут | Назначение | Доступ |
|---|---|---|
| `/` | Главная страница | Все |
| `/surveys` | Список опросов | Все |
| `/surveys/:surveyId/results` | Результаты и диаграмма | Все |
| `/login` | Вход | Гость |
| `/register` | Регистрация | Гость |
| `/surveys/new` | Создание опроса | После входа |
| `/surveys/:surveyId` | Выбор ответа и отправка голоса | После входа |
| `/feedback` | Отправка и список отзывов | После входа |
| `/about` | О проекте | Все |
| `*` | Неизвестная страница | Все |

В исходном MVP голосовал гость. В V2 добавлено предусловие входа;
изменение отражено в `mvp.md`, включая возврат к защищённому действию после авторизации.

## Запуск и проверка

- Из корня: `npm ci`, затем `npm run dev`.
- Vite: `http://127.0.0.1:5174`, фиксированный порт с `strictPort: true`.
- API: порт 3001; Vite проксирует `/api` на `http://localhost:3001`.
- Root-команда запускает API, Vite и сборку `ui-library` в режиме наблюдения.
- `DATABASE_PATH` задаёт файл SQLite. Для проверки сохранения при перезапуске используется тот же путь.
- Дополнительный доверенный Origin задаётся через `FRONTEND_ORIGIN`.
- Все три проекта имеют команды `build`, `dev`, `lint`, `lint:fix`, `test`, `test:coverage`.
- Проверки: 48 тестов (7 UI, 23 frontend, 18 backend), успешная сборка и ESLint без предупреждений.
- Покрытие `Button` и `BarChart` — 100% по четырём метрикам;
  `ui-library/vitest.config.ts` требует не менее 90% для каждого файла.
- API-тесты используют изолированные SQLite-базы; проверяют в том числе повторное открытие файла и сессию.
- Проверка в Chrome включает регистрацию, создание опроса, голосование, отзывы, вход/выход и перезапуск API.
- `docs/screenshots/` содержит актуальные снимки V2; `docs/demo.md` — воспроизводимый план защиты.
- Локальные БД, `node_modules`, `coverage`, `dist`, `.env` и настройки IDE исключены через `.gitignore`.
