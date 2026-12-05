using NodaTime;

namespace WattWise.Domain.Consumption;

/// <summary>
/// The readings of one energy type as an import sends them: slots at one resolution from a UTC start. A <c>null</c> value is a slot
/// with no reading. The Vilnius-to-UTC conversion belongs to the browser; <see cref="SlotStart"/> is the only conversion here.
/// </summary>
/// <param name="EnergyType">The energy type of every reading.</param>
/// <param name="ResolutionMinutes">The slot length: 15 or 60.</param>
/// <param name="StartUtc">The start of the first slot.</param>
/// <param name="Values">The kWh per slot; <c>null</c> for a missing slot.</param>
/// <param name="Estimated">The ascending indexes of the estimated slots.</param>
public sealed record ImportSeries(
    EnergyType EnergyType,
    int ResolutionMinutes,
    Instant StartUtc,
    IReadOnlyList<decimal?> Values,
    IReadOnlyList<int> Estimated)
{
    /// <summary>The start of slot <paramref name="index"/>: the start plus the index times the resolution.</summary>
    public Instant SlotStart(int index)
    {
        return StartUtc + Duration.FromMinutes((long)index * ResolutionMinutes);
    }

    /// <summary>The end of the last slot.</summary>
    public Instant End => SlotStart(Values.Count);

    /// <summary>Never prints the values.</summary>
    public override string ToString()
    {
        return $"ImportSeries {{ EnergyType = {EnergyType}, ResolutionMinutes = {ResolutionMinutes}, Slots = {Values.Count} }}";
    }
}
