using NodaTime;

namespace WattWise.Domain.Consumption;

/// <summary>The kWh of one slot (a quarter hour or an hour) of one energy type of one consumption object. Readings of one object and energy type never overlap.</summary>
public sealed class Reading
{
    /// <summary>The slot of a 15-minute reading, in minutes.</summary>
    public const int QuarterMinutes = 15;

    /// <summary>The slot of an hourly reading, in minutes.</summary>
    public const int HourMinutes = 60;

    /// <summary>The most decimals a reading's kWh keeps.</summary>
    public const int KwhDecimals = 3;

    /// <summary>The largest kWh a reading holds: the bound of its <c>numeric(12,3)</c> column.</summary>
    public const decimal MaxKwh = 999_999_999.999m;

    // Used by EF Core.
    private Reading()
    {
    }

    private Reading(Guid objectId, EnergyType energyType, Instant startUtc, int durationMinutes, decimal kwh, ReadingSource source, ReadingQuality quality)
    {
        ObjectId = objectId;
        EnergyType = energyType;
        StartUtc = startUtc;
        DurationMinutes = durationMinutes;
        Kwh = kwh;
        Source = source;
        Quality = quality;
    }

    public Guid ObjectId { get; private set; }

    public EnergyType EnergyType { get; private set; }

    /// <summary>The start of the slot, in UTC.</summary>
    public Instant StartUtc { get; private set; }

    /// <summary>15 or 60.</summary>
    public int DurationMinutes { get; private set; }

    public decimal Kwh { get; private set; }

    public ReadingSource Source { get; private set; }

    public ReadingQuality Quality { get; private set; }

    /// <summary>Whether a slot of this length exists: 15 or 60 minutes.</summary>
    public static bool IsValidDuration(int durationMinutes)
    {
        return durationMinutes is QuarterMinutes or HourMinutes;
    }

    /// <summary>Whether the instant is the start of a slot of this length: a whole multiple of it since the Unix epoch.</summary>
    public static bool IsAligned(Instant startUtc, int durationMinutes)
    {
        long slotTicks = durationMinutes * NodaConstants.TicksPerMinute;
        long ticks = startUtc.ToUnixTimeTicks();
        return ticks % slotTicks == 0 && Instant.FromUnixTimeTicks(ticks) == startUtc;
    }

    /// <summary>Whether the kWh is a value a reading can hold: at least 0, at most <see cref="MaxKwh"/>, with at most 3 decimals (by value).</summary>
    public static bool IsValidKwh(decimal kwh)
    {
        return kwh is >= 0 and <= MaxKwh && kwh == Math.Round(kwh, KwhDecimals);
    }

    /// <summary>Starts a reading. The input is validated before this call; a value that breaks a rule throws <see cref="ArgumentException"/>.</summary>
    public static Reading Create(
        Guid objectId, EnergyType energyType, Instant startUtc, int durationMinutes, decimal kwh, ReadingSource source, ReadingQuality quality)
    {
        ArgumentOutOfRangeException.ThrowIfEqual(objectId, Guid.Empty);
        if (!IsValidDuration(durationMinutes))
        {
            throw new ArgumentOutOfRangeException(nameof(durationMinutes), "A reading lasts 15 or 60 minutes.");
        }

        if (!IsAligned(startUtc, durationMinutes))
        {
            throw new ArgumentOutOfRangeException(nameof(startUtc), "The start is not aligned to the reading's duration.");
        }

        if (!IsValidKwh(kwh))
        {
            throw new ArgumentOutOfRangeException(nameof(kwh), "The kWh must be between 0 and the maximum, with at most 3 decimals.");
        }

        return new Reading(objectId, energyType, startUtc, durationMinutes, kwh, source, quality);
    }
}
