using NodaTime;

namespace WattWise.Application.Consumption;

/// <summary>One page of an object's readings of one energy type over a range, oldest first.</summary>
/// <param name="Readings">At most <see cref="ListReadingsQueryHandler.PageSize"/> readings.</param>
/// <param name="NextCursor">The opaque cursor of the next page; <c>null</c> on the last page.</param>
/// <param name="TotalReadings">The readings in the whole range, not only this page.</param>
/// <param name="FirstStartUtc">The earliest stored start of the energy type over all time; <c>null</c> when there is none.</param>
/// <param name="LastStartUtc">The latest stored start of the energy type over all time; <c>null</c> when there is none.</param>
public sealed record ReadingsPage(
    IReadOnlyList<ReadingSummary> Readings,
    string? NextCursor,
    int TotalReadings,
    Instant? FirstStartUtc,
    Instant? LastStartUtc);
