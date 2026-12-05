using Mediator;

using WattWise.Application.Results;

namespace WattWise.Application.Consumption;

/// <summary>Creates a consumption object for the account. A name the account already uses (ignoring case) is a conflict.</summary>
/// <param name="AccountId">The account's id, from the access token's <c>sub</c> claim.</param>
/// <param name="Name">The name; the validator rejects a missing or empty one.</param>
/// <param name="PermittedPowerKw">The permitted power in kW, or <c>null</c> for none.</param>
public sealed record CreateConsumptionObjectCommand(Guid AccountId, string? Name, decimal? PermittedPowerKw)
    : ICommand<Result<ConsumptionObjectSummary>>;
