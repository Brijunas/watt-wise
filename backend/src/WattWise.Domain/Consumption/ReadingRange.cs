using NodaTime;

namespace WattWise.Domain.Consumption;

/// <summary>
/// A range of Europe/Vilnius days as the UTC instants it covers: from the start of the first day up to, not including, the start of
/// the day after the last. A reading belongs to it when its start is in that span. Since Vilnius left local mean time
/// (1880) its day edges are whole UTC hours, so no reading straddles one; a day with a clock change is 23 or 25 hours long. Only
/// days before 1880 have an edge that isn't a whole hour.
/// </summary>
/// <param name="FromUtc">The start of the first day, inclusive.</param>
/// <param name="ToUtc">The start of the day after the last day, exclusive.</param>
public sealed record ReadingRange(Instant FromUtc, Instant ToUtc)
{
    /// <summary>The time zone the range's days are in.</summary>
    public const string ZoneId = "Europe/Vilnius";

    /// <summary>The earliest day a range accepts. Together with <see cref="LatestDate"/> it keeps every date calculation inside NodaTime's and PostgreSQL's ranges.</summary>
    public static readonly LocalDate EarliestDate = new(1, 1, 1);

    /// <summary>The latest day a range accepts.</summary>
    public static readonly LocalDate LatestDate = new(9000, 12, 31);

    private static readonly DateTimeZone Zone = DateTimeZoneProviders.Tzdb[ZoneId];

    /// <summary>The end of <see cref="LatestDate"/>: a reading must start before it, so every stored reading falls in some range a list or a delete can ask for.</summary>
    private static readonly Instant LatestEnd = LatestDate.PlusDays(1).AtStartOfDayInZone(Zone).ToInstant();

    /// <summary>Whether a reading may start at this instant: from <see cref="ImportBounds.EarliestStart"/> up to, not including, the end of <see cref="LatestDate"/>.</summary>
    public static bool IsValidStart(Instant startUtc)
    {
        return startUtc >= ImportBounds.EarliestStart && startUtc < LatestEnd;
    }

    /// <summary>Whether the day is one a range accepts: from <see cref="EarliestDate"/> to <see cref="LatestDate"/>.</summary>
    public static bool IsValidDate(LocalDate date)
    {
        return date >= EarliestDate && date <= LatestDate;
    }

    /// <summary>Whether the first day is not after the last.</summary>
    public static bool IsOrdered(LocalDate from, LocalDate to)
    {
        return from <= to;
    }

    /// <summary>Whether the day after <paramref name="to"/> is at most <see cref="ImportBounds.MaxMonths"/> months after <paramref name="from"/>. Both days must be valid.</summary>
    public static bool FitsSpan(LocalDate from, LocalDate to)
    {
        return to.PlusDays(1) <= from.PlusMonths(ImportBounds.MaxMonths);
    }

    /// <summary>The range of the days <paramref name="from"/> to <paramref name="to"/>, both included. The days must be valid, ordered and within the span.</summary>
    public static ReadingRange Create(LocalDate from, LocalDate to)
    {
        if (!IsValidDate(from) || !IsValidDate(to) || !IsOrdered(from, to) || !FitsSpan(from, to))
        {
            throw new ArgumentOutOfRangeException(nameof(to), "The days are not a valid range.");
        }

        return new ReadingRange(
            from.AtStartOfDayInZone(Zone).ToInstant(),
            to.PlusDays(1).AtStartOfDayInZone(Zone).ToInstant());
    }
}
