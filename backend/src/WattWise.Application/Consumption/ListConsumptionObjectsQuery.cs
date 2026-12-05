using Mediator;

using WattWise.Application.Results;

namespace WattWise.Application.Consumption;

/// <summary>The account's consumption objects in creation order.</summary>
/// <param name="AccountId">The account's id, from the access token's <c>sub</c> claim.</param>
public sealed record ListConsumptionObjectsQuery(Guid AccountId) : IQuery<Result<IReadOnlyList<ConsumptionObjectSummary>>>;
