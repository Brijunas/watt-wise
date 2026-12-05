using Mediator;

using WattWise.Application.Results;

namespace WattWise.Application.Consumption;

/// <summary>
/// Deletes every reading of one energy type in a range of Europe/Vilnius days and returns how many. The values are the query
/// string's text, which the validator parses. An unknown object, or another account's, is not found; an empty range deletes 0.
/// </summary>
/// <param name="AccountId">The account's id, from the access token's <c>sub</c> claim.</param>
/// <param name="ObjectId">The consumption object.</param>
/// <param name="EnergyType"><c>P+</c> or <c>P-</c>.</param>
/// <param name="From">The first day, <c>2026-10-25</c>.</param>
/// <param name="To">The last day, included.</param>
public sealed record DeleteReadingRangeCommand(Guid AccountId, Guid ObjectId, string? EnergyType, string? From, string? To)
    : ICommand<Result<int>>;
