using GreyZone.Server.Data;
using GreyZone.Server.Hubs;
using GreyZone.Server.Models;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace GreyZone.Server.Matches;

/// <summary>MatchService: the matchmaking queue and putting players into matches.</summary>
public sealed partial class MatchService
{

    public async Task JoinQueueAsync(string connectionId, string userId, string username, int sidePref,
        string mode = MatchModes.Duel, double difficulty = 0.7, string? start = null)
    {
        start = MatchStarts.Normalize(start);
        if (sidePref is < -1 or > 1)
        {
            sidePref = -1;
        }

        if (!MatchModes.IsValid(mode))
        {
            mode = MatchModes.Duel;
        }

        difficulty = double.IsFinite(difficulty) ? Math.Clamp(difficulty, 0.3, 1.5) : 0.7;

        var outbox = new List<Outgoing>();
        lock (_lock)
        {
            if (_activeMatchByUser.TryGetValue(userId, out var activeId))
            {
                outbox.Add(new Outgoing(connectionId, "Error", new ErrorDto($"You are already in a match ({activeId}). Leave it before queueing.")));
            }
            else
            {
                // A user has at most one queue entry; the newest connection wins.
                _queue.RemoveAll(q => q.UserId == userId);
                _queue.Add(new QueueEntry(connectionId, userId, username, sidePref, mode, difficulty, start));

                while (TryPairLocked(outbox))
                {
                }

                QueueStatusesLocked(outbox);
            }
        }

        await FlushAsync(outbox);
    }

    public async Task LeaveQueueAsync(string connectionId)
    {
        var outbox = new List<Outgoing>();
        lock (_lock)
        {
            if (_queue.RemoveAll(q => q.ConnectionId == connectionId) > 0)
            {
                QueueStatusesLocked(outbox);
            }

            outbox.Add(new Outgoing(connectionId, "QueueStatus", new QueueStatusDto(false, 0, "", 0, 0)));
        }

        await FlushAsync(outbox);
    }

    /// <summary>Makes one match if any mode has the players for it. Caller holds <see cref="_lock"/>.</summary>
    private bool TryPairLocked(List<Outgoing> outbox)
        => TryPairDuelLocked(outbox) || TryPairCoopLocked(outbox) || TryPairTeamsLocked(outbox);

    /// <summary>Two players may face each other unless both insist on the same side.</summary>
    private static bool Opposed(int a, int b) => a == -1 || b == -1 || a != b;

    /// <summary>Two players may share a side unless they insist on different ones.</summary>
    private static bool Allied(int a, int b) => a == -1 || b == -1 || a == b;

    /// <summary>1 v 1: the two longest-waiting players who can face each other.</summary>
    private bool TryPairDuelLocked(List<Outgoing> outbox)
    {
        var waiting = _queue.Where(q => q.Mode == MatchModes.Duel).ToList();
        for (var i = 0; i < waiting.Count; i++)
        {
            for (var j = i + 1; j < waiting.Count; j++)
            {
                var a = waiting[i];
                var b = waiting[j];
                if (!Opposed(a.SidePref, b.SidePref) || a.Start != b.Start)
                {
                    continue;
                }

                var teamA = a.SidePref != -1 ? a.SidePref : b.SidePref != -1 ? 1 - b.SidePref : Random.Shared.Next(2);
                CreateMatchLocked(MatchModes.Duel, [(a, teamA), (b, 1 - teamA)], -1, 1, outbox);
                return true;
            }
        }

        return false;
    }

    /// <summary>Two against the computer: the two longest-waiting players who can share a side.</summary>
    private bool TryPairCoopLocked(List<Outgoing> outbox)
    {
        var waiting = _queue.Where(q => q.Mode == MatchModes.Coop).ToList();
        for (var i = 0; i < waiting.Count; i++)
        {
            for (var j = i + 1; j < waiting.Count; j++)
            {
                var a = waiting[i];
                var b = waiting[j];
                if (!Allied(a.SidePref, b.SidePref) || a.Start != b.Start)
                {
                    continue;
                }

                var team = a.SidePref != -1 ? a.SidePref : b.SidePref != -1 ? b.SidePref : Random.Shared.Next(2);
                // the player who has waited longest sets the strength of the computer
                CreateMatchLocked(MatchModes.Coop, [(a, team), (b, team)], 1 - team, a.Difficulty, outbox);
                return true;
            }
        }

        return false;
    }

    /// <summary>2 v 2: for each start, the four longest-waiting players of whom no more than two insist on one side.</summary>
    private bool TryPairTeamsLocked(List<Outgoing> outbox)
    {
        foreach (var start in _queue.Where(q => q.Mode == MatchModes.Teams).Select(q => q.Start).Distinct().ToList())
        {
            if (TryPairTeamsLocked(outbox, start))
            {
                return true;
            }
        }

        return false;
    }

    private bool TryPairTeamsLocked(List<Outgoing> outbox, string start)
    {
        var chosen = new List<QueueEntry>();
        var wants = new int[2];
        foreach (var q in _queue.Where(q => q.Mode == MatchModes.Teams && q.Start == start))
        {
            if (q.SidePref != -1 && wants[q.SidePref] >= 2)
            {
                continue;
            }

            if (q.SidePref != -1)
            {
                wants[q.SidePref]++;
            }

            chosen.Add(q);
            if (chosen.Count == 4)
            {
                break;
            }
        }

        if (chosen.Count < 4)
        {
            return false;
        }

        // players who asked for a side get it; the rest fill the places left, in a random order
        var size = new int[2];
        var seats = new List<(QueueEntry Entry, int Team)>();
        foreach (var q in chosen.Where(q => q.SidePref != -1))
        {
            seats.Add((q, q.SidePref));
            size[q.SidePref]++;
        }

        foreach (var q in chosen.Where(q => q.SidePref == -1).OrderBy(_ => Random.Shared.Next()))
        {
            var team = size[0] >= 2 ? 1 : size[1] >= 2 ? 0 : Random.Shared.Next(2);
            seats.Add((q, team));
            size[team]++;
        }

        CreateMatchLocked(MatchModes.Teams, seats, -1, 1, outbox);
        return true;
    }

    /// <summary>Takes the players out of the queue, creates their match and tells each of them. Caller holds <see cref="_lock"/>.</summary>
    private void CreateMatchLocked(string mode, List<(QueueEntry Entry, int Team)> seats, int botTeam, double difficulty, List<Outgoing> outbox)
    {
        foreach (var (entry, _) in seats)
        {
            _queue.Remove(entry);
        }

        var match = new Match
        {
            Seed = Random.Shared.Next(),
            Mode = mode,
            Start = seats[0].Entry.Start,
            BotTeam = botTeam,
            Difficulty = difficulty,
            Players = seats
                .Select((s, seat) => new MatchPlayer(s.Entry.UserId, s.Entry.Username, s.Team)
                {
                    ConnectionId = s.Entry.ConnectionId,
                    Seat = seat,
                })
                .ToArray(),
        };

        _matches[match.Id] = match;
        lock (match.Sync)
        {
            foreach (var (entry, team) in seats)
            {
                _activeMatchByUser[entry.UserId] = match.Id;
                outbox.Add(new Outgoing(entry.ConnectionId, "MatchFound", match.ToInfo(team)));
            }
        }

        StartJoinTimeout(match);
        log.LogInformation("Match {MatchId} created ({Mode}, {Start} start): {Players}, computer on team {BotTeam}, seed {Seed}",
            match.Id, mode, match.Start, string.Join(", ", seats.Select(s => $"{s.Entry.Username} (team {s.Team})")), botTeam, match.Seed);
    }

    /// <summary>Queues a QueueStatus for everyone still waiting. Caller holds <see cref="_lock"/>.</summary>
    private void QueueStatusesLocked(List<Outgoing> outbox)
    {
        // players wait in line with those who want the same kind of match and the same start
        foreach (var group in _queue.GroupBy(q => (q.Mode, q.Start)))
        {
            var waiting = group.ToList();
            for (var i = 0; i < waiting.Count; i++)
            {
                outbox.Add(new Outgoing(waiting[i].ConnectionId, "QueueStatus",
                    new QueueStatusDto(true, i + 1, group.Key.Mode, waiting.Count, MatchModes.PlayersNeeded(group.Key.Mode))));
            }
        }
    }

    private async Task FlushAsync(List<Outgoing> outbox)
    {
        foreach (var message in outbox)
        {
            try
            {
                await hub.Clients.Client(message.ConnectionId).SendAsync(message.Event, message.Payload);
            }
            catch (Exception ex)
            {
                log.LogWarning(ex, "Failed to send {Event} to connection {ConnectionId}", message.Event, message.ConnectionId);
            }
        }
    }
}
