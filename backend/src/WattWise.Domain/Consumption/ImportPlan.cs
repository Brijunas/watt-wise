using NodaTime;

namespace WattWise.Domain.Consumption;

/// <summary>What importing one series would do. The counts are in file readings (the non-null slots).</summary>
/// <param name="NewReadings">File readings with no stored reading in their slot.</param>
/// <param name="IdenticalReadings">File readings equal to what is stored.</param>
/// <param name="DifferingReadings">File readings that differ from what is stored.</param>
/// <param name="DifferingManualReadings">Differing readings whose group has a stored manual reading.</param>
/// <param name="Samples">The first differing groups in time order, at most <see cref="ReadingImportPlanner.MaxSamples"/>.</param>
/// <param name="DeleteStarts">The starts of the stored readings to delete.</param>
/// <param name="Inserts">The readings to write, in time order.</param>
public sealed record ImportPlan(
    int NewReadings,
    int IdenticalReadings,
    int DifferingReadings,
    int DifferingManualReadings,
    IReadOnlyList<ImportSample> Samples,
    IReadOnlyList<Instant> DeleteStarts,
    IReadOnlyList<Reading> Inserts)
{
    /// <summary>What the import writes: the readings it inserts.</summary>
    public int WrittenReadings => Inserts.Count;
}
