using Mediator;

using WattWise.Application.Results;

namespace WattWise.Application.Consumption;

/// <summary>
/// Lists an object's readings of one energy type over a range of Europe/Vilnius days, a page at a time. The values are the query
/// string's text, which the validator parses so a bad one is a field message. An unknown object, or another account's, is not found.
/// </summary>
/// <param name="AccountId">The account's id, from the access token's <c>sub</c> claim.</param>
/// <param name="ObjectId">The consumption object.</param>
/// <param name="EnergyType"><c>P+</c> or <c>P-</c>.</param>
/// <param name="From">The first day, <c>2026-10-25</c>.</param>
/// <param name="To">The last day, included.</param>
/// <param name="Cursor">The previous page's <c>nextCursor</c>; <c>null</c> for the first page.</param>
public sealed record ListReadingsQuery(Guid AccountId, Guid ObjectId, string? EnergyType, string? From, string? To, string? Cursor)
    : IQuery<Result<ReadingsPage>>;
