using GreyZone.Server.Data;
using GreyZone.Server.Hubs;
using GreyZone.Server.Models;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace GreyZone.Server.Matches;

/// <summary>MatchService: what a connected player can do inside a match.</summary>
public sealed partial class MatchService
{
    /// <summary>The largest voice handshake message relayed between two players (an SDP description is a few kilobytes).</summary>
    private const int MaxSignalLength = 16000;

    /// <summary>
    /// The order the server adds for a player who has left while a teammate plays on: it frees the units and
    /// buildings that player held, so the teammate can use them. The only order the server ever writes itself.
    /// </summary>
    private const string ReleasePayload = "{\"kind\":\"release\"}";

    private Match? Find(string matchId)
    {
        lock (_lock)
        {
            return _matches.GetValueOrDefault(matchId);
        }
    }

    /// <summary>The connections of everyone still in the match except one player. Call while holding <c>match.Sync</c>.</summary>
    private static List<string> ConnectionsOfOthers(Match match, MatchPlayer player)
        => match.Others(player)
            .Where(p => p.Connected && p.ConnectionId is not null)
            .Select(p => p.ConnectionId!)
            .ToList();

    public async Task<MatchInfo> JoinMatchAsync(string matchId, string connectionId, string userId)
    {
        var match = Find(matchId) ?? throw new HubException("Match not found.");

        MatchInfo info;
        MatchPlayer player;
        string? previousConnection = null;
        var startLoop = false;
        var wasPaused = false;
        List<string> others;
        MatchEndedDto? alreadyEnded = null;
        var stillAway = new List<PlayerConnectionDto>();

        lock (match.Sync)
        {
            player = match.PlayerByUser(userId) ?? throw new HubException("You are not a player in this match.");
            if (player.Left)
            {
                throw new HubException("You left this match.");
            }

            if (player.ConnectionId != connectionId)
            {
                previousConnection = player.ConnectionId;
                player.ConnectionId = connectionId;
            }

            player.Joined = true;
            player.Connected = true;
            CancelGrace(player);

            switch (match.State)
            {
                case MatchState.WaitingForPlayers when match.EveryoneHere:
                    match.State = MatchState.Running;
                    match.StartedAt = DateTime.UtcNow;
                    match.JoinTimeoutCts.Cancel();
                    startLoop = true;
                    break;

                case MatchState.Paused:
                    wasPaused = true;
                    if (match.EveryoneHere)
                    {
                        match.State = MatchState.Running;
                    }

                    break;

                case MatchState.Ended:
                    alreadyEnded = match.Result;
                    break;
            }

            if (match.State != MatchState.Ended)
            {
                foreach (var other in match.Others(player).Where(p => !p.Connected && p.GraceDeadline is not null))
                {
                    var left = Math.Max(0, (int)Math.Ceiling((other.GraceDeadline!.Value - DateTime.UtcNow).TotalSeconds));
                    stillAway.Add(new PlayerConnectionDto(other.Username, false, left));
                }
            }

            others = ConnectionsOfOthers(match, player);
            info = match.ToInfo(player.Team);
        }

        if (previousConnection is not null)
        {
            await hub.Groups.RemoveFromGroupAsync(previousConnection, match.GroupName);
        }

        await hub.Groups.AddToGroupAsync(connectionId, match.GroupName);

        if (startLoop)
        {
            match.LoopTask = Task.Run(() => RunLoopAsync(match));
            log.LogInformation("Match {MatchId} running", match.Id);
        }

        if (wasPaused && others.Count > 0)
        {
            await hub.Clients.Clients(others)
                .SendAsync("PlayerConnection", new PlayerConnectionDto(player.Username, true, 0));
            log.LogInformation("Match {MatchId}: {User} is back", match.Id, player.Username);
        }

        foreach (var away in stillAway)
        {
            await hub.Clients.Client(connectionId).SendAsync("PlayerConnection", away);
        }

        if (alreadyEnded is not null)
        {
            await hub.Clients.Client(connectionId).SendAsync("MatchEnded", alreadyEnded);
        }

        return info;
    }

    public void SendCommand(string matchId, string userId, string payload)
    {
        if (payload is null)
        {
            return;
        }

        var match = Find(matchId);
        if (match is null)
        {
            return;
        }

        lock (match.Sync)
        {
            var player = match.PlayerByUser(userId);
            if (player is null || player.Left || match.State != MatchState.Running)
            {
                return;
            }

            match.Pending.Add(new CommandDto(player.Team, player.Seat, payload));
        }
    }

    /// <summary>A chat line to everyone in the match, or to the sender's own side only.</summary>
    public async Task SendMatchChatAsync(string matchId, string userId, string text, bool teamOnly = false)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            return;
        }

        var match = Find(matchId);
        if (match is null)
        {
            return;
        }

        MatchPlayer? player;
        List<string> side = [];
        lock (match.Sync)
        {
            player = match.PlayerByUser(userId);
            if (player is null || player.Left)
            {
                return;
            }

            if (teamOnly)
            {
                side = match.Active
                    .Where(p => p.Team == player.Team && p.ConnectionId is not null)
                    .Select(p => p.ConnectionId!)
                    .ToList();
            }
        }

        var message = new MatchChatDto(player.Username, player.Team, text, TimeFormat.Now(), teamOnly);
        if (teamOnly)
        {
            await hub.Clients.Clients(side).SendAsync("MatchChat", message);
        }
        else
        {
            await hub.Clients.Group(match.GroupName).SendAsync("MatchChat", message);
        }
    }

    /// <summary>
    /// Passes one voice handshake message (a WebRTC description or candidate) from a player to another player of
    /// the same match. The server reads nothing in it; the sound itself goes from browser to browser.
    /// </summary>
    public async Task SendSignalAsync(string matchId, string userId, string toUsername, string payload)
    {
        if (string.IsNullOrEmpty(payload) || payload.Length > MaxSignalLength || string.IsNullOrEmpty(toUsername))
        {
            return;
        }

        var match = Find(matchId);
        if (match is null)
        {
            return;
        }

        string? target;
        string from;
        lock (match.Sync)
        {
            var player = match.PlayerByUser(userId);
            if (player is null || player.Left)
            {
                return;
            }

            from = player.Username;
            target = match.Others(player)
                .FirstOrDefault(p => string.Equals(p.Username, toUsername, StringComparison.Ordinal) && p.Connected)
                ?.ConnectionId;
        }

        if (target is not null)
        {
            await hub.Clients.Client(target).SendAsync("Signal", new SignalDto(from, payload));
        }
    }

    public async Task ReportHashAsync(string matchId, string userId, int turn, string hash)
    {
        var match = Find(matchId);
        if (match is null || hash is null)
        {
            return;
        }

        var desync = false;
        lock (match.Sync)
        {
            var player = match.PlayerByUser(userId);
            if (player is null || player.Left || match.State == MatchState.Ended)
            {
                return;
            }

            player.Hashes[turn] = hash;
            if (player.Hashes.Count > 512)
            {
                foreach (var stale in player.Hashes.Keys.Where(k => k < turn - 256).ToList())
                {
                    player.Hashes.Remove(stale);
                }
            }

            var differs = match.Others(player).Any(o => o.Hashes.TryGetValue(turn, out var other) && other != hash);
            if (differs && match.LastDesyncTurn != turn)
            {
                match.LastDesyncTurn = turn;
                desync = true;
            }
        }

        if (desync)
        {
            log.LogWarning("Match {MatchId} desync at turn {Turn}", match.Id, turn);
            await hub.Clients.Group(match.GroupName).SendAsync("Desync", new DesyncDto(turn));
        }
    }

    public async Task ReportResultAsync(string matchId, string userId, int winnerTeam)
    {
        if (winnerTeam is not (0 or 1))
        {
            return;
        }

        var match = Find(matchId);
        if (match is null)
        {
            return;
        }

        lock (match.Sync)
        {
            var player = match.PlayerByUser(userId);
            if (player is null || player.Left || match.State == MatchState.Ended)
            {
                return;
            }
        }

        await EndMatchAsync(match, winnerTeam, "hq");
    }

    public async Task LeaveMatchAsync(string matchId, string userId)
    {
        var match = Find(matchId);
        if (match is null)
        {
            return;
        }

        MatchPlayer? player;
        lock (match.Sync)
        {
            player = match.PlayerByUser(userId);
        }

        if (player is not null)
        {
            await DropPlayerAsync(match, player, "forfeit");
        }
    }

    /// <summary>
    /// A player is gone for good. With a teammate still playing, the match goes on without them; with none, the
    /// other side wins for the given reason.
    /// </summary>
    private async Task DropPlayerAsync(Match match, MatchPlayer player, string reason)
    {
        var endFor = -2;
        var startLoop = false;
        string? connection;
        lock (match.Sync)
        {
            if (match.State == MatchState.Ended || player.Left)
            {
                return;
            }

            if (!match.HasTeammate(player))
            {
                endFor = 1 - player.Team;
            }
            else
            {
                player.Left = true;
                player.Connected = false;
                CancelGrace(player);
                match.Pending.Add(new CommandDto(player.Team, player.Seat, ReleasePayload));
                if (match.EveryoneHere)
                {
                    if (match.State == MatchState.Paused)
                    {
                        match.State = MatchState.Running;
                    }
                    else if (match.State == MatchState.WaitingForPlayers)
                    {
                        match.State = MatchState.Running;
                        match.StartedAt = DateTime.UtcNow;
                        match.JoinTimeoutCts.Cancel();
                        startLoop = true;
                    }
                }
            }

            connection = player.ConnectionId;
        }

        if (endFor != -2)
        {
            await EndMatchAsync(match, endFor, reason);
            return;
        }

        lock (_lock)
        {
            if (_activeMatchByUser.TryGetValue(player.UserId, out var id) && id == match.Id)
            {
                _activeMatchByUser.Remove(player.UserId);
            }
        }

        if (connection is not null)
        {
            await hub.Groups.RemoveFromGroupAsync(connection, match.GroupName);
        }

        if (startLoop)
        {
            match.LoopTask = Task.Run(() => RunLoopAsync(match));
        }

        log.LogInformation("Match {MatchId}: {User} left ({Reason}); the match goes on", match.Id, player.Username, reason);
        await hub.Clients.Group(match.GroupName).SendAsync("PlayerLeft", new PlayerLeftDto(player.Username, player.Team, reason));
    }

    public async Task OnDisconnectedAsync(string connectionId, string userId)
    {
        var outbox = new List<Outgoing>();
        string? activeMatchId;
        lock (_lock)
        {
            if (_queue.RemoveAll(q => q.ConnectionId == connectionId) > 0)
            {
                QueueStatusesLocked(outbox);
            }

            _activeMatchByUser.TryGetValue(userId, out activeMatchId);
        }

        await FlushAsync(outbox);

        if (activeMatchId is null)
        {
            return;
        }

        var match = Find(activeMatchId);
        if (match is null)
        {
            return;
        }

        MatchPlayer? player;
        List<string> others = [];
        var paused = false;
        lock (match.Sync)
        {
            player = match.PlayerByUser(userId);
            // Ignore stale connections: a newer connection of the same user already took over.
            if (player is null || player.Left || player.ConnectionId != connectionId || match.State == MatchState.Ended)
            {
                return;
            }

            player.Connected = false;

            if (match.State is MatchState.Running or MatchState.Paused)
            {
                match.State = MatchState.Paused;
                StartGraceLocked(match, player);
                others = ConnectionsOfOthers(match, player);
                paused = true;
            }
            // WaitingForPlayers: the join timeout started at MatchFound still applies.
        }

        if (paused && others.Count > 0)
        {
            log.LogInformation("Match {MatchId} paused: {User} disconnected", match.Id, player.Username);
            await hub.Clients.Clients(others)
                .SendAsync("PlayerConnection", new PlayerConnectionDto(player.Username, false, (int)GracePeriod.TotalSeconds));
        }
    }
}
