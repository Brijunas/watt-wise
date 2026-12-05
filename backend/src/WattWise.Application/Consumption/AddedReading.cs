using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

/// <summary>What adding a reading by hand did.</summary>
/// <param name="Outcome">Added, replaced or unchanged.</param>
/// <param name="Reading">The reading written; <c>null</c> when the outcome is unchanged.</param>
public sealed record AddedReading(ManualReadingOutcome Outcome, ReadingSummary? Reading);
