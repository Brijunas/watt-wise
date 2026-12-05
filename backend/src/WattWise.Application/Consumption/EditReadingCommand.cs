using Mediator;

using NodaTime;

using WattWise.Application.Results;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

/// <summary>
/// Sets the kWh of the reading that starts exactly at <paramref name="StartUtc"/>; it becomes <c>manual</c> and <c>measured</c>
/// and keeps its resolution. An unknown object, another account's, or no such reading is not found.
/// </summary>
/// <param name="AccountId">The account's id, from the access token's <c>sub</c> claim.</param>
/// <param name="ObjectId">The consumption object.</param>
/// <param name="EnergyType">The energy type.</param>
/// <param name="StartUtc">The reading's start.</param>
/// <param name="Kwh">The new kWh.</param>
public sealed record EditReadingCommand(Guid AccountId, Guid ObjectId, EnergyType EnergyType, Instant StartUtc, decimal Kwh)
    : ICommand<Result<ReadingSummary>>
{
    /// <summary>Never prints the kWh.</summary>
    public override string ToString()
    {
        return $"EditReadingCommand {{ EnergyType = {EnergyType} }}";
    }
}
