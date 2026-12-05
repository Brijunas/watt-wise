using NodaTime;

namespace WattWise.Domain.Consumption;

/// <summary>What adding one reading by hand writes.</summary>
/// <param name="Outcome">Added, replaced or unchanged.</param>
/// <param name="DeleteStarts">The starts of the stored readings to delete; empty unless the outcome is replaced.</param>
/// <param name="Insert">The reading to write; <c>null</c> when the outcome is unchanged.</param>
public sealed record ManualReadingPlan(ManualReadingOutcome Outcome, IReadOnlyList<Instant> DeleteStarts, Reading? Insert)
{
    /// <summary>Never prints the reading's kWh.</summary>
    public override string ToString()
    {
        return $"ManualReadingPlan {{ Outcome = {Outcome}, Deletes = {DeleteStarts.Count}, Insert = {Insert is not null} }}";
    }
}
