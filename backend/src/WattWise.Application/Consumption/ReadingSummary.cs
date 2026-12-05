using NodaTime;

using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

/// <summary>A stored reading as the use cases return it.</summary>
/// <param name="StartUtc">The start of the slot, in UTC.</param>
/// <param name="ResolutionMinutes">The slot length: 15 or 60.</param>
/// <param name="Kwh">The kWh.</param>
/// <param name="Source">Where the reading came from.</param>
/// <param name="Quality">Whether it was measured or estimated.</param>
public sealed record ReadingSummary(Instant StartUtc, int ResolutionMinutes, decimal Kwh, ReadingSource Source, ReadingQuality Quality)
{
    /// <summary>Never prints the kWh.</summary>
    public override string ToString()
    {
        return $"ReadingSummary {{ ResolutionMinutes = {ResolutionMinutes}, Source = {Source}, Quality = {Quality} }}";
    }
}
