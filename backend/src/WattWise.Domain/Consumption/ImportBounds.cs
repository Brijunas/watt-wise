using NodaTime;

namespace WattWise.Domain.Consumption;

/// <summary>The size limits of one import, and the earliest start the readings endpoints accept (<see cref="EarliestStart"/>; their latest is <see cref="ReadingRange.IsValidStart"/>).</summary>
public static class ImportBounds
{
    /// <summary>One import spans at most this many calendar months, counted in UTC from its start.</summary>
    public const int MaxMonths = 37;

    /// <summary>
    /// A loose cap on the slots the JSON reader builds: 1131 days of 15 minutes. The most 37 months need is 108,192 slots (1127 days),
    /// so this is above it; the validator's span rule is the real bound.
    /// </summary>
    public const int MaxSlots = 1131 * 96;

    /// <summary>
    /// The earliest start the readings endpoints accept: the start of year 1, the first instant a <see cref="DateTimeOffset"/> holds and
    /// well inside PostgreSQL's <c>timestamptz</c> range, so a start never reaches the database out of range.
    /// </summary>
    public static readonly Instant EarliestStart = Instant.FromUtc(1, 1, 1, 0, 0);

    /// <summary>The latest start the span arithmetic can handle without overflowing an <see cref="Instant"/>.</summary>
    public static readonly Instant LatestStart = Instant.MaxValue - Duration.FromDays(1200);

    /// <summary>The latest end a series starting at <paramref name="startUtc"/> may have. The start must not be after <see cref="LatestStart"/>.</summary>
    public static Instant LatestEnd(Instant startUtc)
    {
        return startUtc.InUtc().LocalDateTime.PlusMonths(MaxMonths).InUtc().ToInstant();
    }
}
