using NodaTime;

namespace WattWise.Application.Consumption;

/// <summary>The earliest and latest stored start of one energy type of an object, over all time.</summary>
/// <param name="FirstStartUtc">The earliest start; <c>null</c> when there are no readings.</param>
/// <param name="LastStartUtc">The latest start; <c>null</c> when there are no readings.</param>
public sealed record ReadingExtent(Instant? FirstStartUtc, Instant? LastStartUtc);
