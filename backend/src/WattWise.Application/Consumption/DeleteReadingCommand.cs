using Mediator;

using WattWise.Application.Results;

namespace WattWise.Application.Consumption;

/// <summary>
/// Deletes the reading that starts exactly at <paramref name="StartUtc"/>. The values are the query string's text, which the
/// validator parses. An unknown object, another account's, or no such reading is not found.
/// </summary>
/// <param name="AccountId">The account's id, from the access token's <c>sub</c> claim.</param>
/// <param name="ObjectId">The consumption object.</param>
/// <param name="EnergyType"><c>P+</c> or <c>P-</c>.</param>
/// <param name="StartUtc">The reading's start, in UTC (<c>Z</c> or <c>+00:00</c>).</param>
public sealed record DeleteReadingCommand(Guid AccountId, Guid ObjectId, string? EnergyType, string? StartUtc) : ICommand<Result<Unit>>;
