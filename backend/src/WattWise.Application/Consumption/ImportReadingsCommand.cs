using Mediator;

using WattWise.Application.Results;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

/// <summary>
/// Imports the series of one file into an object. A dry run counts what would happen and writes nothing; otherwise the readings
/// and the permitted power are written in one transaction. An id that is unknown or belongs to another account is not found.
/// </summary>
/// <param name="AccountId">The account's id, from the access token's <c>sub</c> claim.</param>
/// <param name="ObjectId">The consumption object to import into.</param>
/// <param name="Series">One or two series with distinct energy types.</param>
/// <param name="PermittedPowerKw">The file's permitted power in kW, or <c>null</c> to leave the object's alone.</param>
/// <param name="ConflictPolicy">What to do with a stored reading that differs from the file.</param>
/// <param name="DryRun">Count only; write nothing.</param>
public sealed record ImportReadingsCommand(
    Guid AccountId,
    Guid ObjectId,
    IReadOnlyList<ImportSeries> Series,
    decimal? PermittedPowerKw,
    ConflictPolicy ConflictPolicy,
    bool DryRun) : ICommand<Result<ImportSummary>>
{
    /// <summary>Never prints the readings.</summary>
    public override string ToString()
    {
        return $"ImportReadingsCommand {{ Series = {Series.Count}, ConflictPolicy = {ConflictPolicy}, DryRun = {DryRun} }}";
    }
}
