using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

/// <summary>What an import did (or, for a dry run, would do), summed over its series. The counts are in file readings.</summary>
/// <param name="DryRun">Whether nothing was written.</param>
/// <param name="NewReadings">File readings with no stored reading in their slot.</param>
/// <param name="IdenticalReadings">File readings equal to what is stored.</param>
/// <param name="DifferingReadings">File readings that differ from what is stored.</param>
/// <param name="DifferingManualReadings">Differing readings whose group has a stored manual reading.</param>
/// <param name="WrittenReadings">The readings written; for a dry run what the commit would write under the chosen policy.</param>
/// <param name="Samples">Up to 5 differing groups in time order, <c>P+</c> first.</param>
/// <param name="PermittedPowerChange">The change to the object's permitted power; <c>null</c> when it stays.</param>
public sealed record ImportSummary(
    bool DryRun,
    int NewReadings,
    int IdenticalReadings,
    int DifferingReadings,
    int DifferingManualReadings,
    int WrittenReadings,
    IReadOnlyList<ImportSample> Samples,
    PermittedPowerChange? PermittedPowerChange);
