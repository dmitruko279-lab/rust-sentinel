const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);
const API_BASE_URL = window.RUST_SENTINEL_CONFIG?.API_BASE_URL || "http://127.0.0.1:4174";

const roleLabels = {
  owner: "Власник",
  admin: "Адміністратор",
  chat_moderator: "Модератор чату",
};

const rolePermissions = {
  owner: "Повний доступ: сервери, співробітники, гравці, чат, репорти, бани та мути.",
  admin: "Бачить гравців, чат, репорти, може видавати бани та мути.",
  chat_moderator: "Бачить тільки чат і може видавати мути гравцям.",
};

const demoAccounts = {
  "76561198000000001": "Server Owner",
  "76561198000000002": "Chat Watcher",
  "76561198000000003": "Senior Admin",
};

const state = {
  authed: false,
  activeView: "setup",
  currentUser: null,
  selectedServerId: null,
  selectedPlayerId: null,
  selectedChatPlayerId: null,
  editingServerId: null,
  editingStaffId: null,
  pendingPunishment: null,
  servers: [],
};

const authScreen = $("#authScreen");
const appShell = $("#appShell");
const steamLogin = $("#steamLogin");
const realSteamLogin = $("#realSteamLogin");
const loginSteamInput = $("#loginSteamInput");
const switchAccountButton = $("#switchAccountButton");
const accountName = $("#accountName");
const addServerButton = $("#addServerButton");
const editServerButton = $("#editServerButton");
const deleteServerButton = $("#deleteServerButton");
const serverModal = $("#serverModal");
const serverModalTitle = $("#serverModalTitle");
const serverForm = $("#serverForm");
const serverSubmitButton = $("#serverSubmitButton");
const serverNameInput = $("#serverNameInput");
const serverImageInput = $("#serverImageInput");
const serverList = $("#serverList");
const serverTitle = $("#serverTitle");
const serverState = $("#serverState");
const bindCommand = $("#bindCommand");
const copyBindCommand = $("#copyBindCommand");
const playerSearch = $("#playerSearch");
const playersTable = $("#playersTable");
const chatFeed = $("#chatFeed");
const chatForm = $("#chatForm");
const chatInput = $("#chatInput");
const reportsList = $("#reportsList");
const punishmentsList = $("#punishmentsList");
const staffList = $("#staffList");
const addStaffButton = $("#addStaffButton");
const staffModal = $("#staffModal");
const staffForm = $("#staffForm");
const staffSteamInput = $("#staffSteamInput");
const staffRoleInput = $("#staffRoleInput");
const staffModalTitle = $("#staffModalTitle");
const playerModal = $("#playerModal");
const punishModal = $("#punishModal");
const punishForm = $("#punishForm");
const punishTitle = $("#punishTitle");
const chatActionModal = $("#chatActionModal");
const privateReplyInput = $("#privateReplyInput");
const sendPrivateReply = $("#sendPrivateReply");

function nowTime() {
  return new Date().toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" });
}

function makeToken() {
  return crypto.randomUUID().replaceAll("-", "").slice(0, 24);
}

function avatar(seed) {
  return `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(seed)}`;
}

function activeServer() {
  return accessibleServers().find((server) => server.id === state.selectedServerId) || null;
}

function activeData() {
  return activeServer()?.data || { players: [], chat: [], reports: [], punishments: [], staff: [] };
}

function playerById(id) {
  return activeData().players.find((player) => player.id === id) || null;
}

function accessibleServers() {
  if (!state.currentUser) return [];
  return state.servers.filter(
    (server) =>
      server.ownerSteam === state.currentUser.steam ||
      server.data.staff.some((member) => member.steam === state.currentUser.steam),
  );
}

function currentStaffMember() {
  const server = activeServer();
  if (!server || !state.currentUser) return null;
  if (server.ownerSteam === state.currentUser.steam) {
    return { steam: state.currentUser.steam, role: "owner", name: state.currentUser.name };
  }
  return server.data.staff.find((member) => member.steam === state.currentUser.steam) || null;
}

function currentRole() {
  return currentStaffMember()?.role || null;
}

function canUse(view) {
  const role = currentRole();
  const access = {
    owner: ["setup", "overview", "players", "chat", "reports", "punishments", "staff"],
    admin: ["overview", "players", "chat", "reports", "punishments"],
    chat_moderator: ["chat"],
  };
  return access[role]?.includes(view) || false;
}

function firstAllowedView() {
  return ["setup", "overview", "players", "chat", "reports", "punishments", "staff"].find(canUse) || "setup";
}

function openModal(modal) {
  modal.classList.remove("hidden");
}

function closeModal(modal) {
  modal.classList.add("hidden");
}

function setView(view) {
  if (!canUse(view) && activeServer()) {
    view = firstAllowedView();
  }
  state.activeView = view;
  $$(".view").forEach((item) => item.classList.toggle("active", item.id === view));
  $$(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === view));
}

function createServerData(prefix, variant = 0) {
  const names =
    variant % 2 === 0
      ? ["Kobalt", "Mori", "StepanBandit", "NoMercyUA"]
      : ["Quartz", "Lysa", "NightMiner", "WolfpackUA"];
  const grids = variant % 2 === 0 ? ["L14", "M12", "J9", "O18"] : ["D7", "E8", "G11", "H4"];

  const players = names.map((name, index) => ({
    id: `p${variant}-${index + 1}`,
    nick: name,
    steam: `76561198${variant}${index}45523${index}`,
    avatar: avatar(`${prefix}-${name}`),
    ip: ["91.202.44.18", "37.120.211.90", "176.36.19.4", "185.156.73.41"][index],
    country: ["UA", "PL", "UA", "DE"][index],
    grid: grids[index],
    online: index !== 2,
    joinedAt: ["14:41", "15:08", "13:24", "16:02"][index],
    session: index === 2 ? "offline" : ["2h 18m", "1h 51m", "57m", "34m"][index],
    kills: [74, 61, 48, 93][index] + variant * 7,
    deaths: [21, 18, 32, 27][index],
    hits: [
      { head: 39, body: 24, limbs: 11 },
      { head: 42, body: 14, limbs: 5 },
      { head: 17, body: 22, limbs: 9 },
      { head: 58, body: 27, limbs: 8 },
    ][index],
    team: index < 2 ? [names[0], names[1]] : index === 2 ? ["Solo"] : ["Raven", "Borshch"],
  }));

  return {
    players,
    chat: [
      { id: crypto.randomUUID(), playerId: players[0].id, text: "admin, біля Launch roofcamper", time: "16:22" },
      { id: crypto.randomUUID(), playerId: players[1].id, text: "gg, clean fight", time: "16:23" },
      { id: crypto.randomUUID(), playerId: players[3].id, text: "я зараз на tunnels", time: "16:24" },
      { id: crypto.randomUUID(), playerId: players[2].id, text: "хто бачив heli?", time: "16:26" },
    ],
    reports: [
      {
        id: crypto.randomUUID(),
        from: players[0].nick,
        targetId: players[3].id,
        reason: "Префає через стіни біля Military Tunnels",
        time: "16:28",
        status: "open",
      },
      {
        id: crypto.randomUUID(),
        from: players[1].nick,
        targetId: players[2].id,
        reason: "Токсична поведінка в чаті",
        time: "15:57",
        status: "open",
      },
    ],
    punishments: [
      {
        id: crypto.randomUUID(),
        playerId: players[2].id,
        type: "ban",
        reason: "Teaming limit abuse",
        duration: "7d",
        by: "Steam admin",
        until: "17.05.2026",
      },
    ],
    staff: [
      {
        id: crypto.randomUUID(),
        steam: "76561198000000001",
        name: "Server Owner",
        role: "owner",
      },
      {
        id: crypto.randomUUID(),
        steam: "76561198000000002",
        name: "Chat Watcher",
        role: "chat_moderator",
      },
    ],
  };
}

function createEmptyServerData() {
  return {
    players: [],
    chat: [],
    reports: [],
    punishments: [],
    staff: [],
  };
}

function createServer(name, image = "", options = {}) {
  const token = makeToken();
  const variant = state.servers.length;
  return {
    id: crypto.randomUUID(),
    name,
    image,
    ownerSteam: state.currentUser?.steam || "76561198000000001",
    linked: false,
    token,
    bindCommand: `rcon serverlink.bind ${token}`,
    data: options.demo ? createServerData(name, variant) : createEmptyServerData(),
  };
}

function ensureDemoServer() {
  if (state.servers.length) return;
  const previousUser = state.currentUser;
  state.currentUser = { steam: "76561198000000001", name: demoAccounts["76561198000000001"] };
  const server = createServer("EU Main x2", "", { demo: true });
  server.data.staff.push({
    id: crypto.randomUUID(),
    steam: "76561198000000003",
    name: demoAccounts["76561198000000003"],
    role: "admin",
  });
  state.servers.push(server);
  state.currentUser = previousUser;
}

function renderServerContext() {
  const server = activeServer();
  const servers = accessibleServers();

  serverList.innerHTML = servers
    .map(
      (item) => `
        <button class="server-tile ${item.id === state.selectedServerId ? "active" : ""}" data-server-id="${item.id}">
          ${item.image ? `<img src="${item.image}" alt="">` : `<span class="server-fallback">${item.name.slice(0, 2)}</span>`}
          <span>${item.name}</span>
          <small>${item.linked ? "плагін прив'язано" : "очікує RCON bind"}</small>
        </button>
      `,
    )
    .join("") || `<div class="empty-state">У вас поки немає доступних серверів.</div>`;

  if (!server) {
    serverTitle.textContent = "Додайте перший сервер";
    serverState.textContent = "Сервер не прив'язаний";
    bindCommand.textContent = "serverlink.bind очікує сервер";
    return;
  }

  serverTitle.textContent = server.name;
  serverState.textContent = `${server.linked ? "Плагін підключено" : "Очікує прив'язку плагіна"} · ${roleLabels[currentRole()]}`;
  bindCommand.textContent = server.bindCommand;
}

function applyRoleAccess() {
  const role = currentRole();
  const hasServer = Boolean(activeServer());
  $$(".nav-item").forEach((item) => {
    item.hidden = hasServer && !canUse(item.dataset.view);
  });
  editServerButton.hidden = role !== "owner";
  deleteServerButton.hidden = role !== "owner";
  copyBindCommand.hidden = role !== "owner";
  $("#downloadPlugin").hidden = role !== "owner";
  addStaffButton.hidden = role !== "owner";

  if (hasServer && !canUse(state.activeView)) {
    setView(firstAllowedView());
  }
}

function renderMetrics() {
  const data = activeData();
  const online = data.players.filter((player) => player.online).length;
  $("#onlineMetric").textContent = online;
  $("#sessionsMetric").textContent = online;
  $("#reportsMetric").textContent = data.reports.filter((report) => report.status === "open").length;
  $("#punishmentsMetric").textContent = data.punishments.length;
}

function renderPlayers(filter = "") {
  const query = filter.trim().toLowerCase();
  const players = activeData().players.filter((player) =>
    [player.nick, player.steam, player.ip, player.country, player.grid].some((value) =>
      value.toLowerCase().includes(query),
    ),
  );

  if (!activeServer()) {
    playersTable.innerHTML = `<div class="empty-state">Спочатку додайте сервер і прив'яжіть плагін.</div>`;
    return;
  }

  if (players.length === 0) {
    playersTable.innerHTML = `<div class="empty-state">Гравців ще немає. Вони з'являться після підключення плагіна до сервера.</div>`;
    return;
  }

  playersTable.innerHTML = `
    <div class="player-row header">
      <span>Гравець</span>
      <span>Стан</span>
      <span>Зайшов</span>
      <span>Сесія</span>
      <span>Квадрат</span>
      <span>IP / країна</span>
      <span>K/D</span>
    </div>
    ${players
      .map((player) => {
        const kd = (player.kills / Math.max(player.deaths, 1)).toFixed(2);
        return `
          <article class="player-row player-trigger" data-player-id="${player.id}" tabindex="0">
            <div class="player-name">
              <img class="avatar" src="${player.avatar}" alt="">
              <div>
                <strong>${player.nick}</strong>
                <small>${player.steam}</small>
              </div>
            </div>
            <span class="tag ${player.online ? "online" : "offline"}">
              ${player.online ? "online" : "offline"}
            </span>
            <span>${player.joinedAt}</span>
            <span>${player.session}</span>
            <strong>${player.grid}</strong>
            <span>${player.ip} · ${player.country}</span>
            <strong>${kd}</strong>
          </article>
        `;
      })
      .join("")}
  `;
}

function renderChat() {
  const data = activeData();
  if (!activeServer()) {
    chatFeed.innerHTML = `<div class="empty-state">Спочатку додайте сервер.</div>`;
    return;
  }

  if (data.chat.length === 0) {
    chatFeed.innerHTML = `<div class="empty-state">Чат порожній. Повідомлення з'являться після підключення плагіна.</div>`;
    return;
  }

  chatFeed.innerHTML = data.chat
    .map((message) => {
      const player = playerById(message.playerId);
      return `
        <article class="chat-message" data-chat-id="${message.id}" data-player-id="${message.playerId}" tabindex="0">
          <div>
            <strong>${player?.nick || "SERVER"}</strong>
            <small>${message.time} · global</small>
          </div>
          <span>${message.text}</span>
        </article>
      `;
    })
    .join("");
  chatFeed.scrollTop = chatFeed.scrollHeight;
}

function renderReports() {
  const data = activeData();
  $("#reportsCount").textContent = `${data.reports.length} репорти`;
  if (data.reports.length === 0) {
    reportsList.innerHTML = `<div class="empty-state">Репортів ще немає.</div>`;
    return;
  }

  reportsList.innerHTML = data.reports
    .map((report) => {
      const target = playerById(report.targetId);
      if (!target) return "";
      return `
        <article class="report-card">
          <div>
            <strong>${target.nick}</strong>
            <span>репорт від ${report.from} · ${report.time}</span>
            <p>${report.reason}</p>
          </div>
          <div class="row-actions">
            <button data-report-player="${target.id}" data-report-action="profile">Профіль</button>
            <button data-report-player="${target.id}" data-report-action="mute">Mute</button>
            <button data-report-player="${target.id}" data-report-action="ban">Ban</button>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderPunishments() {
  const data = activeData();
  $("#punishmentsCount").textContent = `${data.punishments.length} активні`;
  if (data.punishments.length === 0) {
    punishmentsList.innerHTML = `<div class="empty-state">Активних банів або мутів ще немає.</div>`;
    return;
  }

  punishmentsList.innerHTML = data.punishments
    .map((punishment) => {
      const player = playerById(punishment.playerId);
      if (!player) return "";
      const undoLabel = punishment.type === "ban" ? "Розбанити" : "Розмутити";
      return `
        <article class="punishment-card">
          <div>
            <strong>${player.nick}</strong>
            <span>${punishment.type.toUpperCase()} · ${punishment.duration} · до ${punishment.until}</span>
            <p>${punishment.reason}</p>
            <small>модератор: ${punishment.by}</small>
          </div>
          <button data-unpunish="${punishment.id}">${undoLabel}</button>
        </article>
      `;
    })
    .join("");
}

function renderStaff() {
  const data = activeData();
  if (!activeServer()) {
    staffList.innerHTML = `<div class="empty-state">Спочатку додайте сервер.</div>`;
    return;
  }

  if (data.staff.length === 0) {
    staffList.innerHTML = `<div class="empty-state">Співробітників ще немає. Owner-доступ має поточний власник сервера.</div>`;
    return;
  }

  staffList.innerHTML = data.staff
    .map(
      (member) => `
        <article class="staff-card">
          <div>
            <strong>${member.name || member.steam}</strong>
            <span>${member.steam}</span>
            <p>${roleLabels[member.role]}</p>
            <small>${rolePermissions[member.role]}</small>
          </div>
          <div class="row-actions">
            <button data-staff-action="promote" data-staff-id="${member.id}">Підвищити</button>
            <button data-staff-action="edit" data-staff-id="${member.id}">Змінити роль</button>
            <button data-staff-action="fire" data-staff-id="${member.id}">Звільнити</button>
          </div>
        </article>
      `,
    )
    .join("");
}

function renderPlayerModal(player) {
  const totalHits = player.hits.head + player.hits.body + player.hits.limbs;
  const head = Math.round((player.hits.head / totalHits) * 100);
  const body = Math.round((player.hits.body / totalHits) * 100);
  const limbs = 100 - head - body;
  const kd = (player.kills / Math.max(player.deaths, 1)).toFixed(2);

  $("#playerModalName").textContent = player.nick;
  $("#playerModalMeta").textContent = `${player.steam} · ${player.ip} · ${player.country} · квадрат ${player.grid}`;
  $("#hitRadial").style.background = `conic-gradient(var(--danger) 0 ${head}%, var(--accent) ${head}% ${
    head + body
  }%, var(--ok) ${head + body}% 100%)`;
  $("#hitRadial").innerHTML = `<span>${head}%</span>`;
  $("#totalKd").textContent = `${kd} K/D`;

  $("#profileStats").innerHTML = `
    <article><span>Kills</span><strong>${player.kills}</strong></article>
    <article><span>Deaths</span><strong>${player.deaths}</strong></article>
    <article><span>Head</span><strong>${head}%</strong></article>
    <article><span>Body</span><strong>${body}%</strong></article>
    <article><span>Limbs</span><strong>${limbs}%</strong></article>
    <article><span>Grid</span><strong>${player.grid}</strong></article>
  `;

  $("#teamMembers").innerHTML = player.team.map((member) => `<span>${member}</span>`).join("");
}

function openPlayerProfile(playerId) {
  const player = playerById(playerId);
  if (!player) return;
  state.selectedPlayerId = playerId;
  renderPlayerModal(player);
  openModal(playerModal);
}

function openServerModal(mode) {
  const server = activeServer();
  state.editingServerId = mode === "edit" && server ? server.id : null;
  serverModalTitle.textContent = state.editingServerId ? "Редагувати сервер" : "Додати сервер";
  serverSubmitButton.textContent = state.editingServerId ? "Зберегти зміни" : "Створити сервер";
  serverNameInput.value = state.editingServerId ? server.name : "";
  serverImageInput.value = state.editingServerId ? server.image : "";
  openModal(serverModal);
}

function openStaffModal(member = null) {
  state.editingStaffId = member?.id || null;
  staffModalTitle.textContent = member ? "Змінити співробітника" : "Додати співробітника";
  staffSteamInput.value = member?.steam || "";
  staffRoleInput.value = member?.role || "chat_moderator";
  openModal(staffModal);
}

function openPunishModal(type, playerId) {
  const role = currentRole();
  if (type === "ban" && role === "chat_moderator") return;
  const player = playerById(playerId);
  if (!player) return;
  state.pendingPunishment = { type, playerId };
  punishTitle.textContent = `${type === "ban" ? "Ban" : "Mute"}: ${player.nick}`;
  closeModal(playerModal);
  closeModal(chatActionModal);
  openModal(punishModal);
}

function applyPunishment() {
  const pending = state.pendingPunishment;
  if (!pending) return;

  const data = activeData();
  const preset = $("#punishReasonPreset").value;
  const custom = $("#punishReasonCustom").value.trim();
  const duration = $("#punishDuration").value;
  const reason = preset === "custom" ? custom || "Custom reason" : preset;

  data.punishments.unshift({
    id: crypto.randomUUID(),
    playerId: pending.playerId,
    type: pending.type,
    reason,
    duration,
    by: "Steam admin",
    until: duration === "permanent" ? "permanent" : duration,
  });

  state.pendingPunishment = null;
  punishForm.reset();
  closeModal(punishModal);
  renderAll();
}

function openChatAction(chatId) {
  const message = activeData().chat.find((item) => item.id === chatId);
  if (!message) return;

  const player = playerById(message.playerId);
  if (!player) return;
  state.selectedChatPlayerId = message.playerId;
  $("#chatActionTitle").textContent = `Повідомлення від ${player.nick}`;
  $("#chatActionMessage").textContent = message.text;
  chatActionModal.querySelector('[data-chat-action="ban"]').hidden = currentRole() === "chat_moderator";
  privateReplyInput.value = "";
  openModal(chatActionModal);
}

function renderAll() {
  const servers = accessibleServers();
  if (!servers.some((server) => server.id === state.selectedServerId)) {
    state.selectedServerId = servers[0]?.id || null;
  }
  accountName.textContent = state.currentUser
    ? `${state.currentUser.name} · ${state.currentUser.steam}`
    : "Steam admin";
  renderServerContext();
  applyRoleAccess();
  renderMetrics();
  renderPlayers(playerSearch?.value || "");
  renderChat();
  renderReports();
  renderPunishments();
  renderStaff();
}

function loginWithSteamId(steam, options = {}) {
  if (options.demo) {
    ensureDemoServer();
  }
  state.currentUser = {
    steam,
    name: demoAccounts[steam] || `Steam ${steam.slice(-4)}`,
  };
  state.authed = true;
  authScreen.classList.add("hidden");
  appShell.classList.remove("hidden");
  state.selectedServerId = accessibleServers()[0]?.id || null;
  setView(firstAllowedView());
  renderAll();
}

function loginFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const steamId = params.get("steamId");
  if (!steamId) return false;
  loginWithSteamId(steamId);
  window.history.replaceState({}, "", window.location.pathname);
  return true;
}

realSteamLogin.addEventListener("click", () => {
  window.location.href = `${API_BASE_URL}/auth/steam`;
});

steamLogin.addEventListener("click", () => {
  loginWithSteamId(loginSteamInput.value.trim(), { demo: true });
});

switchAccountButton.addEventListener("click", () => {
  appShell.classList.add("hidden");
  authScreen.classList.remove("hidden");
});

$$("[data-demo-steam]").forEach((button) => {
  button.addEventListener("click", () => {
    loginSteamInput.value = button.dataset.demoSteam;
  });
});

addServerButton.addEventListener("click", () => openServerModal("create"));
editServerButton.addEventListener("click", () => openServerModal("edit"));

deleteServerButton.addEventListener("click", () => {
  const server = activeServer();
  if (!server || currentRole() !== "owner") return;
  state.servers = state.servers.filter((item) => item.id !== server.id);
  state.selectedServerId = accessibleServers()[0]?.id || null;
  setView(state.selectedServerId ? "setup" : "setup");
  renderAll();
});

serverForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = serverNameInput.value.trim();
  const image = serverImageInput.value.trim();
  if (!name) return;

  if (state.editingServerId) {
    const server = activeServer();
    if (!server || currentRole() !== "owner") return;
    server.name = name;
    server.image = image;
  } else {
    const server = createServer(name, image);
    state.servers.unshift(server);
    state.selectedServerId = server.id;
  }

  state.editingServerId = null;
  serverForm.reset();
  closeModal(serverModal);
  setView("setup");
  renderAll();
});

serverList.addEventListener("click", (event) => {
  const tile = event.target.closest("[data-server-id]");
  if (!tile) return;
  state.selectedServerId = tile.dataset.serverId;
  renderAll();
});

copyBindCommand.addEventListener("click", () => {
  const server = activeServer();
  if (!server || currentRole() !== "owner") return;
  navigator.clipboard?.writeText(server.bindCommand);
  server.linked = true;
  renderAll();
});

$("#downloadPlugin").addEventListener("click", () => {
  const link = document.createElement("a");
  link.href = "plugin/RustSentinel.cs";
  link.download = "RustSentinel.cs";
  document.body.appendChild(link);
  link.click();
  link.remove();
});

$$(".nav-item").forEach((item) => {
  item.addEventListener("click", () => setView(item.dataset.view));
});

playerSearch.addEventListener("input", () => renderPlayers(playerSearch.value));

playersTable.addEventListener("click", (event) => {
  const row = event.target.closest("[data-player-id]");
  if (!row) return;
  openPlayerProfile(row.dataset.playerId);
});

playersTable.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  const row = event.target.closest("[data-player-id]");
  if (!row) return;
  event.preventDefault();
  openPlayerProfile(row.dataset.playerId);
});

chatFeed.addEventListener("click", (event) => {
  const message = event.target.closest("[data-chat-id]");
  if (!message) return;
  openChatAction(message.dataset.chatId);
});

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = chatInput.value.trim();
  if (!text) return;
  activeData().chat.push({ id: crypto.randomUUID(), playerId: "server", text: `[SERVER] ${text}`, time: nowTime() });
  chatInput.value = "";
  renderChat();
});

sendPrivateReply.addEventListener("click", () => {
  const player = playerById(state.selectedChatPlayerId);
  const text = privateReplyInput.value.trim();
  if (!player || !text) return;
  activeData().chat.push({
    id: crypto.randomUUID(),
    playerId: "server",
    text: `[PRIVATE to ${player.nick}] ${text}`,
    time: nowTime(),
  });
  closeModal(chatActionModal);
  renderChat();
});

playerModal.addEventListener("click", (event) => {
  const button = event.target.closest("[data-player-action]");
  if (!button) return;
  openPunishModal(button.dataset.playerAction, state.selectedPlayerId);
});

chatActionModal.addEventListener("click", (event) => {
  const button = event.target.closest("[data-chat-action]");
  if (!button) return;
  if (button.dataset.chatAction === "ban" && currentRole() === "chat_moderator") return;
  openPunishModal(button.dataset.chatAction, state.selectedChatPlayerId);
});

reportsList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-report-action]");
  if (!button) return;
  const playerId = button.dataset.reportPlayer;
  if (button.dataset.reportAction === "profile") openPlayerProfile(playerId);
  if (button.dataset.reportAction === "mute") openPunishModal("mute", playerId);
  if (button.dataset.reportAction === "ban") openPunishModal("ban", playerId);
});

punishmentsList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-unpunish]");
  if (!button) return;
  const data = activeData();
  data.punishments = data.punishments.filter((item) => item.id !== button.dataset.unpunish);
  renderAll();
});

addStaffButton.addEventListener("click", () => {
  if (currentRole() !== "owner") return;
  openStaffModal();
});

staffList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-staff-action]");
  if (!button) return;
  if (currentRole() !== "owner") return;
  const data = activeData();
  const member = data.staff.find((item) => item.id === button.dataset.staffId);
  if (!member) return;

  if (button.dataset.staffAction === "fire") {
    data.staff = data.staff.filter((item) => item.id !== member.id);
  }

  if (button.dataset.staffAction === "promote") {
    member.role = member.role === "chat_moderator" ? "admin" : "owner";
  }

  if (button.dataset.staffAction === "edit") {
    openStaffModal(member);
    return;
  }

  renderAll();
});

staffForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (currentRole() !== "owner") return;
  const data = activeData();
  const steam = staffSteamInput.value.trim();
  const role = staffRoleInput.value;
  if (!steam) return;

  if (state.editingStaffId) {
    const member = data.staff.find((item) => item.id === state.editingStaffId);
    member.steam = steam;
    member.role = role;
    member.name = roleLabels[role];
  } else {
    data.staff.unshift({
      id: crypto.randomUUID(),
      steam,
      name: roleLabels[role],
      role,
    });
  }

  state.editingStaffId = null;
  staffForm.reset();
  closeModal(staffModal);
  renderAll();
});

punishForm.addEventListener("submit", (event) => {
  event.preventDefault();
  applyPunishment();
});

$$("[data-close-modal]").forEach((button) => {
  button.addEventListener("click", () => closeModal($(`#${button.dataset.closeModal}`)));
});

$$(".modal-backdrop").forEach((backdrop) => {
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) closeModal(backdrop);
  });
});

loginFromUrl();
