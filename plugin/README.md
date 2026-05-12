# Rust Sentinel uMod/Oxide Plugin

Файл `RustSentinel.cs` є першим scaffold плагіна для Rust-сервера.

## Встановлення

1. Скопіювати `RustSentinel.cs` у папку:

```text
oxide/plugins/
```

2. У кабінеті Rust Sentinel створити сервер.
3. Скопіювати персональну RCON-команду.
4. Виконати її в RCON:

```text
serverlink.bind <server_token>
```

5. Перевірити статус:

```text
sentinel.status
```

## Що вже закладено

- Bind сервера через індивідуальний token.
- Отримання `pluginToken` від backend.
- Відправка `server_online`.
- Heartbeat кожні 30 секунд.
- Відправка подій входу/виходу гравця.
- Відправка global chat.
- Відправка combat kill events: attacker, victim, weapon, hit area, distance, grid.
- Команда репорта з гри: `sentinel.report <playerNameOrSteamId> <reason>`.
- Polling команд із сайту кожні 3 секунди.
- Виконання команд із сайту: server say, private reply, mute, unmute, ban, unban, kick.
- Ack виконаних команд назад у backend.

## Команди

- `serverlink.bind <server_token>` - прив'язати сервер.
- `sentinel.status` - перевірити статус.
- `sentinel.report <playerNameOrSteamId> <reason>` - відправити репорт у сайт.

## Що ще треба перевірити на живому сервері

- Назви console-команд mute/ban можуть відрізнятись залежно від модераційних плагінів сервера.
- IP/country enrichment краще робити на backend, а не в плагіні.
- Для production треба HTTPS API URL, не `http://127.0.0.1:4174`.
