using Mediator;

using NodaTime;

using WattWise.Application.Results;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

/// <summary>
/// Adds one reading by hand, source <c>manual</c> and quality <c>measured</c>. When stored readings overlap the slot, the policy
/// decides: <c>overwrite</c> replaces them, <c>fillMissing</c> writes nothing. An id that is unknown or belongs to another account is not found.
/// </summary>
/// <param name="AccountId">The account's id, from the access token's <c>sub</c> claim.</param>
/// <param name="ObjectId">The consumption object.</param>
/// <param name="EnergyType">The energy type.</param>
/// <param name="StartUtc">The start of the slot, aligned to the resolution.</param>
/// <param name="ResolutionMinutes">The slot length: 15 or 60.</param>
/// <param name="Kwh">The kWh.</param>
/// <param name="ConflictPolicy">What to do when stored readings overlap the slot.</param>
public sealed record AddReadingCommand(
    Guid AccountId,
    Guid ObjectId,
    EnergyType EnergyType,
    Instant StartUtc,
    int ResolutionMinutes,
    decimal Kwh,
    ConflictPolicy ConflictPolicy) : ICommand<Result<AddedReading>>
{
    /// <summary>Never prints the kWh.</summary>
    public override string ToString()
    {
        return $"AddReadingCommand {{ EnergyType = {EnergyType}, ResolutionMinutes = {ResolutionMinutes}, ConflictPolicy = {ConflictPolicy} }}";
    }
}
