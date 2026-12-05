using NodaTime;

namespace WattWise.Domain.Consumption;

/// <summary>The size limits of one import.</summary>
public static class ImportBounds
{
    /// <summary>One import spans at most this many calendar months, counted in UTC from its start.</summary>
    public const int MaxMonths = 37;

    /// <summary>
    /// A loose cap on the slots the JSON reader builds: 1131 days of 15 minutes. The most 37 months need is 108,192 slots (1127 days),
    /// so this is above it; the validator's span rule is the real bound.
    /// </summary>
    public const int MaxSlots = 1131 * 96;

    /// <summary>The latest start the span arithmetic can handle without overflowing an <see cref="Instant"/>.</summary>
    public static readonly Instant LatestStart = Instant.MaxValue - Duration.FromDays(1200);

    /// <summary>The latest end a series starting at <paramref name="startUtc"/> may have. The start must not be after <see cref="LatestStart"/>.</summary>
    public static Instant LatestEnd(Instant startUtc)
    {
        return startUtc.InUtc().LocalDateTime.PlusMonths(MaxMonths).InUtc().ToInstant();
    }
}
