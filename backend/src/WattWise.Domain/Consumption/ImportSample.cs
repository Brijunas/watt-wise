using NodaTime;

namespace WattWise.Domain.Consumption;

/// <summary>One differing group of an import: the stored kWh against the file's. A group of mixed resolutions is shown at the hour.</summary>
/// <param name="EnergyType">The energy type.</param>
/// <param name="StartUtc">The start of the group's slot.</param>
/// <param name="ResolutionMinutes">The length of that slot: 15 or 60.</param>
/// <param name="StoredKwh">The stored kWh (the sum when the group has several stored readings).</param>
/// <param name="FileKwh">The file's kWh (the sum when the group has several file readings).</param>
/// <param name="StoredSource"><see cref="ReadingSource.Manual"/> when any stored reading of the group is manual.</param>
public sealed record ImportSample(
    EnergyType EnergyType, Instant StartUtc, int ResolutionMinutes, decimal StoredKwh, decimal FileKwh, ReadingSource StoredSource);
