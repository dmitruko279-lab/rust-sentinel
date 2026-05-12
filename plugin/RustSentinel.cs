using System;
using System.Collections.Generic;
using Newtonsoft.Json;
using Oxide.Core;
using Oxide.Core.Libraries.Covalence;
using UnityEngine;

namespace Oxide.Plugins
{
    [Info("Rust Sentinel", "Rust Sentinel", "0.2.0")]
    [Description("Connects a Rust server to the Rust Sentinel admin panel.")]
    public class RustSentinel : CovalencePlugin
    {
        private PluginConfig config;
        private Timer heartbeatTimer;
        private Timer commandPollTimer;

        private class PluginConfig
        {
            public string ApiBaseUrl = "http://127.0.0.1:4174";
            public string BindToken = "";
            public string PluginToken = "";
            public string ServerId = "";
            public float HeartbeatSeconds = 30f;
            public float CommandPollSeconds = 3f;
        }

        private class BindResponse
        {
            public string serverId;
            public string pluginToken;
        }

        private class CommandEnvelope
        {
            public List<SentinelCommand> commands = new List<SentinelCommand>();
        }

        private class SentinelCommand
        {
            public string id;
            public string type;
            public Dictionary<string, object> payload = new Dictionary<string, object>();
        }

        protected override void LoadDefaultConfig()
        {
            config = new PluginConfig();
            SaveConfig();
        }

        protected override void LoadConfig()
        {
            base.LoadConfig();
            config = Config.ReadObject<PluginConfig>() ?? new PluginConfig();
        }

        protected override void SaveConfig()
        {
            Config.WriteObject(config, true);
        }

        private void Init()
        {
            AddCovalenceCommand("serverlink.bind", nameof(BindServerCommand));
            AddCovalenceCommand("sentinel.status", nameof(StatusCommand));
            AddCovalenceCommand("sentinel.report", nameof(ReportCommand));
        }

        private void Unload()
        {
            heartbeatTimer?.Destroy();
            commandPollTimer?.Destroy();
        }

        private void OnServerInitialized()
        {
            if (!IsLinked())
            {
                Puts("Rust Sentinel is not linked. Run: serverlink.bind <server_token>");
                return;
            }

            SendPluginEvent("server_online", ServerPayload());
            StartTimers();
        }

        private void StartTimers()
        {
            heartbeatTimer?.Destroy();
            commandPollTimer?.Destroy();

            heartbeatTimer = timer.Every(config.HeartbeatSeconds, () =>
            {
                SendPluginEvent("heartbeat", ServerPayload());
            });

            commandPollTimer = timer.Every(config.CommandPollSeconds, PollCommands);
        }

        private void OnUserConnected(IPlayer player)
        {
            SendPluginEvent("player_connected", PlayerPayload(player));
        }

        private void OnUserDisconnected(IPlayer player, string reason)
        {
            var payload = PlayerPayload(player);
            payload["reason"] = reason;
            SendPluginEvent("player_disconnected", payload);
        }

        private object OnUserChat(IPlayer player, string message)
        {
            SendPluginEvent("chat_global", new Dictionary<string, object>
            {
                ["steamId"] = player.Id,
                ["name"] = player.Name,
                ["message"] = message,
                ["grid"] = GridForPlayer(player)
            });

            return null;
        }

        private void OnEntityDeath(BaseCombatEntity entity, HitInfo info)
        {
            var victim = entity as BasePlayer;
            var attacker = info?.InitiatorPlayer;
            if (victim == null || attacker == null || victim.userID == attacker.userID)
            {
                return;
            }

            SendPluginEvent("combat_kill", new Dictionary<string, object>
            {
                ["attackerSteamId"] = attacker.UserIDString,
                ["attackerName"] = attacker.displayName,
                ["victimSteamId"] = victim.UserIDString,
                ["victimName"] = victim.displayName,
                ["weapon"] = info?.WeaponPrefab?.ShortPrefabName ?? info?.Weapon?.ShortPrefabName ?? "unknown",
                ["hitArea"] = HitArea(info),
                ["distance"] = Vector3.Distance(attacker.transform.position, victim.transform.position),
                ["grid"] = GridForPosition(victim.transform.position)
            });
        }

        private void BindServerCommand(IPlayer player, string command, string[] args)
        {
            if (!player.IsAdmin)
            {
                player.Reply("Only server admins can bind Rust Sentinel.");
                return;
            }

            if (args.Length < 1)
            {
                player.Reply("Usage: serverlink.bind <server_token>");
                return;
            }

            config.BindToken = args[0];
            SaveConfig();

            var body = JsonConvert.SerializeObject(new Dictionary<string, object>
            {
                ["bindToken"] = config.BindToken,
                ["hostname"] = ConVar.Server.hostname,
                ["port"] = ConVar.Server.port
            });

            Post("/plugin/bind", body, null, (code, response) =>
            {
                if (code < 200 || code >= 300)
                {
                    player.Reply($"Rust Sentinel bind failed: HTTP {code}");
                    return;
                }

                var result = JsonConvert.DeserializeObject<BindResponse>(response);
                config.ServerId = result?.serverId ?? "";
                config.PluginToken = result?.pluginToken ?? "";
                SaveConfig();
                StartTimers();

                player.Reply("Rust Sentinel server linked successfully.");
                SendPluginEvent("server_online", ServerPayload());
            });
        }

        private void StatusCommand(IPlayer player, string command, string[] args)
        {
            player.Reply(IsLinked()
                ? $"Rust Sentinel linked. ServerId: {config.ServerId}"
                : "Rust Sentinel is not linked. Run: serverlink.bind <server_token>");
        }

        private void ReportCommand(IPlayer player, string command, string[] args)
        {
            if (args.Length < 2)
            {
                player.Reply("Usage: sentinel.report <playerNameOrSteamId> <reason>");
                return;
            }

            var targetQuery = args[0];
            var reason = string.Join(" ", args, 1, args.Length - 1);
            var target = players.FindPlayer(targetQuery);

            SendPluginEvent("report_created", new Dictionary<string, object>
            {
                ["reporterSteamId"] = player.Id,
                ["reporterName"] = player.Name,
                ["targetSteamId"] = target?.Id ?? targetQuery,
                ["targetName"] = target?.Name ?? targetQuery,
                ["reason"] = reason
            });

            player.Reply("Report sent to Rust Sentinel moderators.");
        }

        private void PollCommands()
        {
            if (!IsLinked())
            {
                return;
            }

            Get("/plugin/commands", (code, response) =>
            {
                if (code < 200 || code >= 300)
                {
                    Puts($"Rust Sentinel command poll failed: HTTP {code}");
                    return;
                }

                var envelope = JsonConvert.DeserializeObject<CommandEnvelope>(response);
                if (envelope?.commands == null)
                {
                    return;
                }

                foreach (var command in envelope.commands)
                {
                    ExecuteCommand(command);
                }
            });
        }

        private void ExecuteCommand(SentinelCommand command)
        {
            var ok = true;
            var result = "ok";

            try
            {
                switch (command.type)
                {
                    case "server_say":
                        ServerSay(GetString(command.payload, "message"));
                        break;
                    case "private_reply":
                        PrivateReply(GetString(command.payload, "targetSteamId"), GetString(command.payload, "message"));
                        break;
                    case "mute":
                        ConsoleSystem.Run(ConsoleSystem.Option.Server, "mute", GetString(command.payload, "targetSteamId"), GetString(command.payload, "duration"), GetString(command.payload, "reason"));
                        break;
                    case "unmute":
                        ConsoleSystem.Run(ConsoleSystem.Option.Server, "unmute", GetString(command.payload, "targetSteamId"));
                        break;
                    case "ban":
                        ConsoleSystem.Run(ConsoleSystem.Option.Server, "banid", GetString(command.payload, "targetSteamId"), GetString(command.payload, "reason"));
                        break;
                    case "unban":
                        ConsoleSystem.Run(ConsoleSystem.Option.Server, "unban", GetString(command.payload, "targetSteamId"));
                        break;
                    case "kick":
                        ConsoleSystem.Run(ConsoleSystem.Option.Server, "kick", GetString(command.payload, "targetSteamId"), GetString(command.payload, "reason"));
                        break;
                    default:
                        ok = false;
                        result = $"unknown command: {command.type}";
                        break;
                }
            }
            catch (Exception ex)
            {
                ok = false;
                result = ex.Message;
            }

            AckCommand(command.id, ok, result);
        }

        private void ServerSay(string message)
        {
            if (string.IsNullOrEmpty(message))
            {
                return;
            }

            server.Broadcast(message);
        }

        private void PrivateReply(string targetSteamId, string message)
        {
            var target = players.FindPlayerById(targetSteamId);
            target?.Message(message);
        }

        private Dictionary<string, object> ServerPayload()
        {
            return new Dictionary<string, object>
            {
                ["hostname"] = ConVar.Server.hostname,
                ["port"] = ConVar.Server.port,
                ["maxPlayers"] = ConVar.Server.maxplayers,
                ["players"] = players.Connected.Count
            };
        }

        private Dictionary<string, object> PlayerPayload(IPlayer player)
        {
            return new Dictionary<string, object>
            {
                ["steamId"] = player.Id,
                ["name"] = player.Name,
                ["address"] = player.Address,
                ["country"] = "",
                ["grid"] = GridForPlayer(player),
                ["isConnected"] = player.IsConnected
            };
        }

        private string GridForPlayer(IPlayer player)
        {
            var basePlayer = player.Object as BasePlayer;
            return basePlayer == null ? "" : GridForPosition(basePlayer.transform.position);
        }

        private string GridForPosition(Vector3 position)
        {
            var size = ConVar.Server.worldsize;
            if (size <= 0)
            {
                size = 4500;
            }

            var offsetX = position.x + size / 2f;
            var offsetZ = size / 2f - position.z;
            var gridSize = 150f;
            var x = Mathf.Clamp(Mathf.FloorToInt(offsetX / gridSize), 0, 25);
            var z = Mathf.Max(0, Mathf.FloorToInt(offsetZ / gridSize));
            var letter = ((char)('A' + x)).ToString();
            return $"{letter}{z}";
        }

        private string HitArea(HitInfo info)
        {
            if (info == null)
            {
                return "unknown";
            }

            var bone = StringPool.Get(info.HitBone).ToLowerInvariant();
            if (bone.Contains("head") || bone.Contains("neck"))
            {
                return "head";
            }

            if (bone.Contains("hand") || bone.Contains("arm") || bone.Contains("leg") || bone.Contains("foot"))
            {
                return "limbs";
            }

            return "body";
        }

        private void SendPluginEvent(string type, Dictionary<string, object> payload)
        {
            if (!IsLinked())
            {
                return;
            }

            var body = JsonConvert.SerializeObject(new Dictionary<string, object>
            {
                ["type"] = type,
                ["payload"] = payload
            });

            Post("/plugin/events", body, config.PluginToken, (code, response) =>
            {
                if (code < 200 || code >= 300)
                {
                    Puts($"Rust Sentinel event failed: {type}, HTTP {code}");
                }
            });
        }

        private void AckCommand(string commandId, bool ok, string result)
        {
            var body = JsonConvert.SerializeObject(new Dictionary<string, object>
            {
                ["ok"] = ok,
                ["result"] = result
            });

            Post($"/plugin/commands/{commandId}/ack", body, config.PluginToken, (code, response) =>
            {
                if (code < 200 || code >= 300)
                {
                    Puts($"Rust Sentinel command ack failed: {commandId}, HTTP {code}");
                }
            });
        }

        private void Get(string path, Action<int, string> callback)
        {
            webrequest.Enqueue(
                $"{config.ApiBaseUrl}{path}",
                null,
                callback,
                this,
                Core.Libraries.RequestMethod.GET,
                Headers(config.PluginToken)
            );
        }

        private void Post(string path, string body, string pluginToken, Action<int, string> callback)
        {
            webrequest.Enqueue(
                $"{config.ApiBaseUrl}{path}",
                body,
                callback,
                this,
                Core.Libraries.RequestMethod.POST,
                Headers(pluginToken)
            );
        }

        private Dictionary<string, string> Headers(string pluginToken)
        {
            var headers = new Dictionary<string, string>
            {
                ["Content-Type"] = "application/json"
            };

            if (!string.IsNullOrEmpty(pluginToken))
            {
                headers["X-Plugin-Token"] = pluginToken;
            }

            return headers;
        }

        private bool IsLinked()
        {
            return !string.IsNullOrEmpty(config.PluginToken);
        }

        private string GetString(Dictionary<string, object> payload, string key)
        {
            if (payload == null || !payload.ContainsKey(key) || payload[key] == null)
            {
                return "";
            }

            return payload[key].ToString();
        }
    }
}
