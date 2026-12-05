using NodaTime;

namespace WattWise.Domain.Consumption;

/// <summary>
/// Plans adding one reading by hand. Pure: the caller reads the stored readings that overlap the slot, under the object's lock, and
/// applies the plan. It is not <see cref="ReadingImportPlanner"/>: a manual add never sums quarters against an hour and writes
/// the source <c>manual</c>. The rules are "Readings" in consumption-api.md.
/// </summary>
public static class ManualReadingPlanner
{
    /// <summary>
    /// With nothing stored in the slot the reading is added. With stored readings in it (the same slot, an hour around a quarter or
    /// quarters inside an hour), <see cref="ConflictPolicy.Overwrite"/> deletes all of them and writes the reading, even when the kWh is
    /// equal (the source becomes <c>manual</c>), and <see cref="ConflictPolicy.FillMissing"/> writes nothing.
    /// </summary>
    /// <param name="objectId">The consumption object.</param>
    /// <param name="energyType">The energy type of the reading.</param>
    /// <param name="startUtc">The start of the slot, aligned to <paramref name="resolutionMinutes"/>.</param>
    /// <param name="resolutionMinutes">The slot length: 15 or 60.</param>
    /// <param name="kwh">The reading's kWh.</param>
    /// <param name="policy">What to do when the slot holds stored readings.</param>
    /// <param name="storedOverlapping">The stored readings of the energy type that overlap the slot.</param>
    public static ManualReadingPlan PlanAdd(
        Guid objectId,
        EnergyType energyType,
        Instant startUtc,
        int resolutionMinutes,
        decimal kwh,
        ConflictPolicy policy,
        IReadOnlyList<Reading> storedOverlapping)
    {
        if (storedOverlapping.Count > 0 && policy == ConflictPolicy.FillMissing)
        {
            return new ManualReadingPlan(ManualReadingOutcome.Unchanged, [], null);
        }

        Reading reading = Reading.Create(objectId, energyType, startUtc, resolutionMinutes, kwh, ReadingSource.Manual, ReadingQuality.Measured);
        return storedOverlapping.Count == 0
            ? new ManualReadingPlan(ManualReadingOutcome.Added, [], reading)
            : new ManualReadingPlan(ManualReadingOutcome.Replaced, [.. storedOverlapping.Select(stored => stored.StartUtc)], reading);
    }
}
