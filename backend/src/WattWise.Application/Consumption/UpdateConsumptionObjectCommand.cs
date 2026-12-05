using Mediator;

using WattWise.Application.Results;

namespace WattWise.Application.Consumption;

/// <summary>Replaces an object's name and permitted power; <c>null</c> power clears it. An id that is unknown or belongs to another account is not found.</summary>
/// <param name="AccountId">The account's id, from the access token's <c>sub</c> claim.</param>
/// <param name="Id">The object to change.</param>
/// <param name="Name">The new name; the validator rejects a missing or empty one.</param>
/// <param name="PermittedPowerKw">The new permitted power in kW, or <c>null</c> for none.</param>
public sealed record UpdateConsumptionObjectCommand(Guid AccountId, Guid Id, string? Name, decimal? PermittedPowerKw)
    : ICommand<Result<ConsumptionObjectSummary>>;
