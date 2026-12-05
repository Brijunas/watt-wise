using Mediator;

using NodaTime;

using WattWise.Application.Results;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

public sealed class ListReadingsQueryHandler(IConsumptionObjectRepository objects, IConsumptionQueries queries)
    : IQueryHandler<ListReadingsQuery, Result<ReadingsPage>>
{
    /// <summary>The most readings one page holds.</summary>
    public const int PageSize = 1000;

    public async ValueTask<Result<ReadingsPage>> Handle(ListReadingsQuery query, CancellationToken cancellationToken)
    {
        ConsumptionObject? consumptionObject = await objects.GetAsync(query.AccountId, query.ObjectId, cancellationToken);
        if (consumptionObject is null)
        {
            return ConsumptionErrors.ObjectNotFound();
        }

        EnergyType energyType = ReadingQueryText.ParseEnergyType(query.EnergyType);
        ReadingRange range = ReadingQueryText.ParseRange(query.From, query.To);
        Instant? after = null;
        if (query.Cursor is not null)
        {
            ReadingQueryText.TryParseUtcInstant(query.Cursor, out Instant cursor);
            after = cursor;
        }

        // One more than a page, to see whether another follows.
        IReadOnlyList<ReadingSummary> found = await queries.GetReadingsPageAsync(
            consumptionObject.Id, energyType, range.FromUtc, range.ToUtc, after, PageSize + 1, cancellationToken);
        bool hasNext = found.Count > PageSize;
        IReadOnlyList<ReadingSummary> readings = hasNext ? [.. found.Take(PageSize)] : found;
        int total = await queries.CountReadingsAsync(consumptionObject.Id, energyType, range.FromUtc, range.ToUtc, cancellationToken);
        ReadingExtent extent = await queries.GetReadingExtentAsync(consumptionObject.Id, energyType, cancellationToken);

        return new ReadingsPage(
            readings,
            hasNext ? ReadingQueryText.FormatCursor(readings[^1].StartUtc) : null,
            total,
            extent.FirstStartUtc,
            extent.LastStartUtc);
    }
}
