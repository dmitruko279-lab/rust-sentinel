# Rust Sentinel Backend

Перший API scaffold без зовнішніх залежностей. Він тримає дані в пам'яті, але маршрути вже відповідають майбутній архітектурі з PostgreSQL.

## Запуск

```powershell
node backend/api-server.js
```

API стартує на:

```text
http://127.0.0.1:4174
```

Для реального Steam login локально потрібно запустити одночасно:

```powershell
node server.js
node backend/api-server.js
```

Після цього відкрийте:

```text
http://127.0.0.1:4173/index.html
```

Кнопка `Увійти через Steam` перенаправляє на Steam OpenID, а callback повертає на сайт з вашим SteamID.

## Основні маршрути

- `GET /health`
- `GET /auth/steam`
- `GET /auth/steam/callback`
- `GET /me/servers` з header `X-Steam-Id`
- `POST /servers` з header `X-Steam-Id`
- `GET /servers/:serverId`
- `PATCH /servers/:serverId`
- `DELETE /servers/:serverId`
- `GET /servers/:serverId/players`
- `GET /servers/:serverId/chat`
- `POST /servers/:serverId/chat`
- `GET /servers/:serverId/reports`
- `GET /servers/:serverId/punishments`
- `POST /servers/:serverId/punishments`
- `GET /servers/:serverId/staff`
- `POST /servers/:serverId/staff`
- `POST /plugin/bind`
- `POST /plugin/events`
- `GET /plugin/commands`
- `POST /plugin/commands/:commandId/ack`

## Доступи

Backend визначає сервери користувача через `X-Steam-Id`:

- якщо `steamId` є `ownerSteamId`, користувач owner;
- якщо `steamId` є в `server_staff`, користувач бачить сервер за своєю роллю;
- якщо SteamID немає ніде, сервер не повертається.

Ролі:

- `owner`: повний доступ;
- `admin`: гравці, чат, репорти, бани/мути;
- `chat_moderator`: чат і mute.

## Plugin bind

Сайт показує owner унікальну команду:

```text
rcon serverlink.bind <bindToken>
```

Плагін відправляє token в:

```text
POST /plugin/bind
```

Backend повертає:

```json
{
  "serverId": "...",
  "pluginToken": "..."
}
```

Після цього плагін використовує `X-Plugin-Token` для подій.

## Plugin commands

Коли сайт створює дію модерації або повідомлення, backend кладе command у чергу.

Плагін кожні кілька секунд викликає:

```text
GET /plugin/commands
```

Після виконання підтверджує:

```text
POST /plugin/commands/:commandId/ack
```

Підтримані типи команд:

- `server_say`
- `private_reply`
- `mute`
- `unmute`
- `ban`
- `unban`
- `kick`
