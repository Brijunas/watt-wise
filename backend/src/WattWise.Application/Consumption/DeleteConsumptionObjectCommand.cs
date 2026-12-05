using Mediator;

using WattWise.Application.Results;

namespace WattWise.Application.Consumption;

/// <summary>Deletes an object with its readings. An id that is unknown or belongs to another account is not found.</summary>
/// <param name="AccountId">The account's id, from the access token's <c>sub</c> claim.</param>
/// <param name="Id">The object to delete.</param>
public sealed record DeleteConsumptionObjectCommand(Guid AccountId, Guid Id) : ICommand<Result<Unit>>;
