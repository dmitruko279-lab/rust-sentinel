const http = require("http");
const crypto = require("crypto");

const port = Number(process.env.RS_API_PORT || 4174);
const webBaseUrl = process.env.RS_WEB_BASE_URL || "http://127.0.0.1:4173";
const apiBaseUrl = process.env.RS_API_BASE_URL || `http://127.0.0.1:${port}`;
const steamOpenIdUrl = "https://steamcommunity.com/openid/login";

const roles = {
  owner: ["servers:write", "staff:write", "players:read", "chat:write", "reports:write", "punishments:write"],
  admin: ["players:read", "chat:write", "reports:write", "punishments:write"],
  chat_moderator: ["chat:write", "mute:write"],
};

const db = {
  users: [
    { steamId: "76561198000000001", name: "Server Owner" },
    { steamId: "76561198000000002", name: "Chat Watcher" },
    { steamId: "76561198000000003", name: "Senior Admin" },
  ],
  servers: [],
  staff: [],
  players: [],
  chat: [],
  reports: [],
  punishments: [],
  pluginEvents: [],
  pluginCommands: [],
};

function id(prefix) {
  return `${prefix}_${crypto.randomUUID()}`;
}

function token() {
  return crypto.randomBytes(24).toString("hex");
}

function seed() {
  const serverId = id("srv");
  const bindToken = token();
  db.servers.push({
    id: serverId,
    ownerSteamId: "76561198000000001",
    name: "EU Main x2",
    imageUrl: "",
    bindToken,
    pluginStatus: "pending",
    createdAt: new Date().toISOString(),
  });
  db.staff.push(
    { id: id("staff"), serverId, steamId: "76561198000000001", role: "owner" },
    { id: id("staff"), serverId, steamId: "76561198000000002", role: "chat_moderator" },
    { id: id("staff"), serverId, steamId: "76561198000000003", role: "admin" },
  );

  const players = [
    ["Kobalt", "76561198120455231", "91.202.44.18", "UA", "L14"],
    ["Mori", "76561198099811142", "37.120.211.90", "PL", "M12"],
    ["StepanBandit", "76561198245488510", "176.36.19.4", "UA", "J9"],
  ];

  players.forEach(([name, steamId, ip, country, grid], index) => {
    db.players.push({
      id: id("player"),
      serverId,
      steamId,
      name,
      avatarUrl: `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(name)}`,
      ip,
      country,
      grid,
      online: index !== 2,
      joinedAt: new Date(Date.now() - (index + 1) * 1300000).toISOString(),
      sessionSeconds: index === 2 ? 0 : (index + 1) * 1800,
      kills: [74, 61, 48][index],
      deaths: [21, 18, 32][index],
      hitHead: [39, 42, 17][index],
      hitBody: [24, 14, 22][index],
      hitLimbs: [11, 5, 9][index],
      team: index === 2 ? ["Solo"] : ["Kobalt", "Mori"],
    });
  });

  db.chat.push({
    id: id("chat"),
    serverId,
    playerSteamId: "76561198120455231",
    scope: "global",
    text: "admin, біля Launch roofcamper",
    createdAt: new Date().toISOString(),
  });
}

function json(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Steam-Id, X-Plugin-Token",
  });
  res.end(JSON.stringify(body, null, 2));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
  });
}

function currentSteamId(req) {
  return req.headers["x-steam-id"];
}

function staffFor(serverId, steamId) {
  return db.staff.find((member) => member.serverId === serverId && member.steamId === steamId);
}

function hasPermission(serverId, steamId, permission) {
  const staff = staffFor(serverId, steamId);
  if (!staff) return false;
  return roles[staff.role]?.includes(permission) || false;
}

function publicServer(server, steamId) {
  const staff = staffFor(server.id, steamId);
  return {
    ...server,
    bindCommand: `rcon serverlink.bind ${server.bindToken}`,
    currentRole: staff?.role || null,
  };
}

function routeKey(method, pathname) {
  return `${method} ${pathname}`;
}

function redirect(res, location) {
  res.writeHead(302, { Location: location });
  res.end();
}

function steamLoginUrl() {
  const params = new URLSearchParams({
    "openid.ns": "http://specs.openid.net/auth/2.0",
    "openid.mode": "checkid_setup",
    "openid.return_to": `${apiBaseUrl}/auth/steam/callback`,
    "openid.realm": apiBaseUrl,
    "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
    "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select",
  });

  return `${steamOpenIdUrl}?${params.toString()}`;
}

async function verifySteamAssertion(url) {
  const params = new URLSearchParams(url.search);
  params.set("openid.mode", "check_authentication");

  const response = await fetch(steamOpenIdUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });
  const text = await response.text();
  if (!text.includes("is_valid:true")) {
    throw new Error("Steam OpenID verification failed");
  }

  const claimedId = url.searchParams.get("openid.claimed_id") || "";
  const match = claimedId.match(/\/id\/(\d+)$/);
  if (!match) {
    throw new Error("SteamID was not returned");
  }

  return match[1];
}

async function handle(req, res) {
  if (req.method === "OPTIONS") {
    json(res, 204, {});
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const steamId = currentSteamId(req);
  const key = routeKey(req.method, url.pathname);

  try {
    if (key === "GET /health") {
      json(res, 200, { ok: true, service: "rust-sentinel-api" });
      return;
    }

    if (key === "GET /auth/steam") {
      redirect(res, steamLoginUrl());
      return;
    }

    if (key === "GET /auth/steam/callback") {
      const steamId = await verifySteamAssertion(url);
      const existingUser = db.users.find((user) => user.steamId === steamId);
      if (!existingUser) {
        db.users.push({
          steamId,
          name: `Steam ${steamId.slice(-4)}`,
          createdAt: new Date().toISOString(),
        });
      }

      const redirectUrl = new URL(`${webBaseUrl}/index.html`);
      redirectUrl.searchParams.set("steamId", steamId);
      redirectUrl.searchParams.set("auth", "steam");
      redirect(res, redirectUrl.toString());
      return;
    }

    if (key === "GET /me/servers") {
      if (!steamId) return json(res, 401, { error: "Missing X-Steam-Id" });
      const servers = db.servers
        .filter((server) => staffFor(server.id, steamId))
        .map((server) => publicServer(server, steamId));
      json(res, 200, { servers });
      return;
    }

    if (key === "POST /servers") {
      if (!steamId) return json(res, 401, { error: "Missing X-Steam-Id" });
      const body = await parseBody(req);
      const server = {
        id: id("srv"),
        ownerSteamId: steamId,
        name: body.name,
        imageUrl: body.imageUrl || "",
        bindToken: token(),
        pluginStatus: "pending",
        createdAt: new Date().toISOString(),
      };
      db.servers.push(server);
      db.staff.push({ id: id("staff"), serverId: server.id, steamId, role: "owner" });
      json(res, 201, { server: publicServer(server, steamId) });
      return;
    }

    const serverMatch = url.pathname.match(/^\/servers\/([^/]+)(?:\/([^/]+))?$/);
    if (serverMatch) {
      const [, serverId, child] = serverMatch;
      const server = db.servers.find((item) => item.id === serverId);
      if (!server) return json(res, 404, { error: "Server not found" });
      if (!steamId || !staffFor(serverId, steamId)) return json(res, 403, { error: "No access to this server" });

      if (req.method === "GET" && !child) {
        json(res, 200, { server: publicServer(server, steamId) });
        return;
      }

      if (req.method === "PATCH" && !child) {
        if (!hasPermission(serverId, steamId, "servers:write")) return json(res, 403, { error: "Owner role required" });
        const body = await parseBody(req);
        server.name = body.name ?? server.name;
        server.imageUrl = body.imageUrl ?? server.imageUrl;
        json(res, 200, { server: publicServer(server, steamId) });
        return;
      }

      if (req.method === "DELETE" && !child) {
        if (!hasPermission(serverId, steamId, "servers:write")) return json(res, 403, { error: "Owner role required" });
        db.servers = db.servers.filter((item) => item.id !== serverId);
        db.staff = db.staff.filter((item) => item.serverId !== serverId);
        json(res, 200, { ok: true });
        return;
      }

      if (req.method === "GET" && child === "players") {
        if (!hasPermission(serverId, steamId, "players:read")) return json(res, 403, { error: "Players permission required" });
        json(res, 200, { players: db.players.filter((player) => player.serverId === serverId) });
        return;
      }

      if (req.method === "GET" && child === "chat") {
        json(res, 200, { chat: db.chat.filter((message) => message.serverId === serverId) });
        return;
      }

      if (req.method === "POST" && child === "chat") {
        if (!hasPermission(serverId, steamId, "chat:write")) return json(res, 403, { error: "Chat permission required" });
        const body = await parseBody(req);
        const message = {
          id: id("chat"),
          serverId,
          playerSteamId: body.playerSteamId || null,
          scope: body.scope || "server",
          text: body.text,
          createdAt: new Date().toISOString(),
        };
        db.chat.push(message);
        db.pluginCommands.push({
          id: id("cmd"),
          serverId,
          type: body.targetSteamId ? "private_reply" : "server_say",
          payload: {
            targetSteamId: body.targetSteamId || body.playerSteamId || null,
            message: body.text,
          },
          status: "pending",
          createdAt: new Date().toISOString(),
        });
        json(res, 201, { message });
        return;
      }

      if (req.method === "GET" && child === "reports") {
        if (!hasPermission(serverId, steamId, "reports:write")) return json(res, 403, { error: "Reports permission required" });
        json(res, 200, { reports: db.reports.filter((report) => report.serverId === serverId) });
        return;
      }

      if (req.method === "GET" && child === "punishments") {
        if (!hasPermission(serverId, steamId, "punishments:write")) return json(res, 403, { error: "Punishments permission required" });
        json(res, 200, { punishments: db.punishments.filter((punishment) => punishment.serverId === serverId) });
        return;
      }

      if (req.method === "POST" && child === "punishments") {
        const body = await parseBody(req);
        const permission = body.type === "mute" ? "mute:write" : "punishments:write";
        if (!hasPermission(serverId, steamId, permission)) return json(res, 403, { error: "Punishment permission required" });
        const punishment = {
          id: id("pun"),
          serverId,
          targetSteamId: body.targetSteamId,
          type: body.type,
          reason: body.reason,
          duration: body.duration,
          createdBySteamId: steamId,
          createdAt: new Date().toISOString(),
          expiresAt: body.expiresAt || null,
          active: true,
        };
        db.punishments.push(punishment);
        db.pluginCommands.push({
          id: id("cmd"),
          serverId,
          type: body.type,
          payload: {
            targetSteamId: body.targetSteamId,
            reason: body.reason,
            duration: body.duration,
          },
          status: "pending",
          createdAt: new Date().toISOString(),
        });
        json(res, 201, { punishment });
        return;
      }

      if (req.method === "GET" && child === "staff") {
        if (!hasPermission(serverId, steamId, "staff:write")) return json(res, 403, { error: "Owner role required" });
        json(res, 200, { staff: db.staff.filter((member) => member.serverId === serverId) });
        return;
      }

      if (req.method === "POST" && child === "staff") {
        if (!hasPermission(serverId, steamId, "staff:write")) return json(res, 403, { error: "Owner role required" });
        const body = await parseBody(req);
        const member = {
          id: id("staff"),
          serverId,
          steamId: body.steamId,
          role: body.role,
        };
        db.staff.push(member);
        json(res, 201, { member });
        return;
      }
    }

    if (key === "POST /plugin/bind") {
      const body = await parseBody(req);
      const server = db.servers.find((item) => item.bindToken === body.bindToken);
      if (!server) return json(res, 404, { error: "Invalid bind token" });
      server.pluginStatus = "linked";
      server.pluginToken = token();
      server.lastPluginSeenAt = new Date().toISOString();
      json(res, 200, { serverId: server.id, pluginToken: server.pluginToken });
      return;
    }

    if (key === "POST /plugin/events") {
      const pluginToken = req.headers["x-plugin-token"];
      const server = db.servers.find((item) => item.pluginToken === pluginToken);
      if (!server) return json(res, 403, { error: "Invalid plugin token" });
      const body = await parseBody(req);
      const event = {
        id: id("evt"),
        serverId: server.id,
        type: body.type,
        payload: body.payload || {},
        createdAt: new Date().toISOString(),
      };
      db.pluginEvents.push(event);
      server.lastPluginSeenAt = event.createdAt;
      json(res, 201, { event });
      return;
    }

    if (key === "GET /plugin/commands") {
      const pluginToken = req.headers["x-plugin-token"];
      const server = db.servers.find((item) => item.pluginToken === pluginToken);
      if (!server) return json(res, 403, { error: "Invalid plugin token" });
      const commands = db.pluginCommands.filter(
        (command) => command.serverId === server.id && command.status === "pending",
      );
      commands.forEach((command) => {
        command.status = "leased";
        command.leasedAt = new Date().toISOString();
      });
      json(res, 200, { commands });
      return;
    }

    const commandAckMatch = url.pathname.match(/^\/plugin\/commands\/([^/]+)\/ack$/);
    if (req.method === "POST" && commandAckMatch) {
      const pluginToken = req.headers["x-plugin-token"];
      const server = db.servers.find((item) => item.pluginToken === pluginToken);
      if (!server) return json(res, 403, { error: "Invalid plugin token" });
      const command = db.pluginCommands.find(
        (item) => item.id === commandAckMatch[1] && item.serverId === server.id,
      );
      if (!command) return json(res, 404, { error: "Command not found" });
      const body = await parseBody(req);
      command.status = body.ok ? "done" : "failed";
      command.result = body.result || "";
      command.completedAt = new Date().toISOString();
      json(res, 200, { command });
      return;
    }

    json(res, 404, { error: "Route not found" });
  } catch (error) {
    json(res, 400, { error: error.message });
  }
}

seed();

http.createServer(handle).listen(port, "127.0.0.1", () => {
  console.log(`Rust Sentinel API: http://127.0.0.1:${port}`);
});
