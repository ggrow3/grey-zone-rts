using GreyZone.Server.Models;

namespace GreyZone.Server.Matches;

public enum MatchState
{
    WaitingForPlayers,
    Running,
    Paused,
    Ended,
}

/// <summary>The kinds of online match. A side may have one or two players; in a co-op match the computer plays the other side.</summary>
public static class MatchModes
{
    /// <summary>One player against one player.</summary>
    public const string Duel = "1v1";

    /// <summary>Two players against two players. Each pair shares one army.</summary>
    public const string Teams = "2v2";

    /// <summary>Two players share one army against the computer.</summary>
    public const string Coop = "coop";

    public static bool IsValid(string? mode) => mode is Duel or Teams or Coop;

    /// <summary>How many players a match of this kind needs.</summary>
    public static int PlayersNeeded(string mode) => mode == Teams ? 4 : 2;
}

/// <summary>How a match begins: the classic start, or the Front mode (a lean start, doctrine drafts, supply lines).</summary>
public static class MatchStarts
{
    public const string Standard = "standard";
    public const string Front = "front";

    /// <summary>A start the client may ask for; anything else is the classic start.</summary>
    public static string Normalize(string? start) => start == Front ? Front : Standard;
}

public sealed class MatchPlayer(string userId, string username, int team)
{
    public string UserId { get; } = userId;
    public string Username { get; } = username;
    public int Team { get; } = team;

    /// <summary>
    /// This player's place in the match (the index in <see cref="Match.Players"/>). Every order carries it, so the
    /// game can tell the two players of one side apart.
    /// </summary>
    public int Seat { get; init; }

    /// <summary>Most recent connection for this player (the one that received MatchFound or last called JoinMatch).</summary>
    public string? ConnectionId { get; set; }

    /// <summary>Has called JoinMatch at least once (and is therefore in the match group).</summary>
    public bool Joined { get; set; }

    public bool Connected { get; set; }

    /// <summary>Has left for good (forfeit, or did not return in time) while a teammate plays on.</summary>
    public bool Left { get; set; }

    public CancellationTokenSource? GraceCts { get; set; }
    public DateTime? GraceDeadline { get; set; }

    /// <summary>Recent state hashes reported by this player, keyed by turn.</summary>
    public Dictionary<int, string> Hashes { get; } = new();
}

public sealed class Match
{
    public string Id { get; } = Guid.NewGuid().ToString("N");
    public required int Seed { get; init; }
    public required MatchPlayer[] Players { get; init; }
    public string Mode { get; init; } = MatchModes.Duel;

    /// <summary>The side the computer plays, or -1 when both sides are people.</summary>
    public int BotTeam { get; init; } = -1;

    /// <summary>The strength of the computer side (0.5 easy, 0.7 normal, 1 hard).</summary>
    public double Difficulty { get; init; } = 1;

    /// <summary>How the match begins: <see cref="MatchStarts.Standard"/> or <see cref="MatchStarts.Front"/>.</summary>
    public string Start { get; init; } = MatchStarts.Standard;

    public MatchState State { get; set; } = MatchState.WaitingForPlayers;
    public int Turn { get; set; }
    public List<TurnDto> History { get; } = new();
    public List<CommandDto> Pending { get; set; } = new();

    public DateTime CreatedAt { get; } = DateTime.UtcNow;
    public DateTime? StartedAt { get; set; }
    public DateTime? EndedAt { get; set; }
    public MatchEndedDto? Result { get; set; }

    public int LastDesyncTurn { get; set; } = -1;

    public CancellationTokenSource LoopCts { get; } = new();
    public CancellationTokenSource JoinTimeoutCts { get; } = new();
    public Task? LoopTask { get; set; }

    /// <summary>Guards all mutable match state above.</summary>
    public object Sync { get; } = new();

    public string GroupName => "match:" + Id;

    public MatchPlayer? PlayerByUser(string userId)
        => Players.FirstOrDefault(p => p.UserId == userId);

    /// <summary>The players still in the match.</summary>
    public IEnumerable<MatchPlayer> Active => Players.Where(p => !p.Left);

    /// <summary>Everyone still in the match except <paramref name="player"/>.</summary>
    public IEnumerable<MatchPlayer> Others(MatchPlayer player) => Active.Where(p => p != player);

    /// <summary>Every player still in the match has joined and is connected: the clock may run.</summary>
    public bool EveryoneHere => Active.All(p => p.Joined && p.Connected);

    /// <summary>Someone other than <paramref name="player"/> still plays that player's side.</summary>
    public bool HasTeammate(MatchPlayer player) => Others(player).Any(p => p.Team == player.Team);

    /// <summary>Snapshot for a given recipient. Call while holding <see cref="Sync"/>.</summary>
    public MatchInfo ToInfo(int yourTeam) => new(
        Id,
        Seed,
        yourTeam,
        Players.Select(p => new MatchPlayerDto(p.Username, p.Team, p.Seat)).ToList(),
        Turn,
        History.ToList(),
        State == MatchState.Running,
        Mode,
        BotTeam,
        Difficulty,
        Start);
}
