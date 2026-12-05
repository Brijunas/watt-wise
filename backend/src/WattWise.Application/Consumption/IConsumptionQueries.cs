using NodaTime;

using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

public interface IConsumptionQueries
{
    /// <summary>The account's consumption objects in creation order (by id, a version 7 GUID).</summary>
    Task<IReadOnlyList<ConsumptionObjectSummary>> GetObjectsAsync(Guid accountId, CancellationToken cancellationToken);

    /// <summary>
    /// Up to <paramref name="limit"/> readings of the object and energy type that start from <paramref name="fromUtc"/> up to, not
    /// including, <paramref name="toUtc"/> and, when <paramref name="afterUtc"/> is given, after it, oldest first.
    /// </summary>
    Task<IReadOnlyList<ReadingSummary>> GetReadingsPageAsync(
        Guid objectId, EnergyType energyType, Instant fromUtc, Instant toUtc, Instant? afterUtc, int limit, CancellationToken cancellationToken);

    /// <summary>How many readings of the object and energy type start from <paramref name="fromUtc"/> up to, not including, <paramref name="toUtc"/>.</summary>
    Task<int> CountReadingsAsync(Guid objectId, EnergyType energyType, Instant fromUtc, Instant toUtc, CancellationToken cancellationToken);

    /// <summary>The earliest and latest stored start of the object's readings of the energy type, over all time.</summary>
    Task<ReadingExtent> GetReadingExtentAsync(Guid objectId, EnergyType energyType, CancellationToken cancellationToken);
}
