using System.Globalization;

using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Tests.Consumption;

/// <summary>What the readings tests share: ids, a first day, readings made at a start, and readings as one line of text.</summary>
internal static class ReadingText
{
    public static readonly Guid AccountId = Guid.Parse("00000000-0000-0000-0000-0000000000a1");
    public static readonly Guid OtherAccountId = Guid.Parse("00000000-0000-0000-0000-0000000000a2");

    /// <summary>2026-01-01T00:00Z.</summary>
    public static readonly Instant Midnight = Instant.FromUtc(2026, 1, 1, 0, 0);

    public static Reading Made(Guid objectId, Instant start, int minutes, decimal kwh, EnergyType energyType = EnergyType.PPlus, ReadingSource source = ReadingSource.Imported, ReadingQuality quality = ReadingQuality.Estimated) =>
        Reading.Create(objectId, energyType, start, minutes, kwh, source, quality);

    /// <summary>A summary as <c>start|minutes|kWh|source|quality</c>, <c>none</c> for null.</summary>
    public static string Describe(ReadingSummary? reading) =>
        reading is null
            ? "none"
            : string.Create(CultureInfo.InvariantCulture, $"{reading.StartUtc}|{reading.ResolutionMinutes}|{reading.Kwh}|{reading.Source}|{reading.Quality}");

    /// <summary>The stored readings of the host as <c>P+ start|minutes|kWh|source|quality</c>, ordered by type then start, joined with a comma.</summary>
    public static string Stored(ConsumptionHost host) =>
        string.Join(
            ",",
            host.Readings.Stored
                .OrderBy(reading => reading.EnergyType).ThenBy(reading => reading.StartUtc)
                .Select(reading => string.Create(
                    CultureInfo.InvariantCulture,
                    $"{EnergyTypeCodes.ToCode(reading.EnergyType)} {reading.StartUtc}|{reading.DurationMinutes}|{reading.Kwh}|{reading.Source}|{reading.Quality}")));
}
