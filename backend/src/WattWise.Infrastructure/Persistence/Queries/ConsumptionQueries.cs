using Microsoft.EntityFrameworkCore;

using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;

namespace WattWise.Infrastructure.Persistence.Queries;

internal sealed class ConsumptionQueries(AppDbContext context) : IConsumptionQueries
{
    public async Task<IReadOnlyList<ConsumptionObjectSummary>> GetObjectsAsync(Guid accountId, CancellationToken cancellationToken)
    {
        return await context.Set<ConsumptionObject>().AsNoTracking()
            .Where(consumptionObject => consumptionObject.AccountId == accountId)
            .OrderBy(consumptionObject => consumptionObject.Id)
            .Select(consumptionObject => new ConsumptionObjectSummary(consumptionObject.Id, consumptionObject.Name, consumptionObject.PermittedPowerKw))
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<ReadingSummary>> GetReadingsPageAsync(
        Guid objectId, EnergyType energyType, Instant fromUtc, Instant toUtc, Instant? afterUtc, int limit, CancellationToken cancellationToken)
    {
        // A keyset page: the primary key (object, energy type, start) serves both the filter and the order.
        IQueryable<Reading> readings = InRange(objectId, energyType, fromUtc, toUtc);
        if (afterUtc is { } after)
        {
            readings = readings.Where(reading => reading.StartUtc > after);
        }

        return await readings
            .OrderBy(reading => reading.StartUtc)
            .Take(limit)
            .Select(reading => new ReadingSummary(reading.StartUtc, reading.DurationMinutes, reading.Kwh, reading.Source, reading.Quality))
            .ToListAsync(cancellationToken);
    }

    public async Task<int> CountReadingsAsync(Guid objectId, EnergyType energyType, Instant fromUtc, Instant toUtc, CancellationToken cancellationToken)
    {
        return await InRange(objectId, energyType, fromUtc, toUtc).CountAsync(cancellationToken);
    }

    public async Task<ReadingExtent> GetReadingExtentAsync(Guid objectId, EnergyType energyType, CancellationToken cancellationToken)
    {
        IQueryable<Reading> readings = context.Set<Reading>().AsNoTracking()
            .Where(reading => reading.ObjectId == objectId && reading.EnergyType == energyType);
        Instant? first = await readings.MinAsync(reading => (Instant?)reading.StartUtc, cancellationToken);
        Instant? last = await readings.MaxAsync(reading => (Instant?)reading.StartUtc, cancellationToken);
        return new ReadingExtent(first, last);
    }

    private IQueryable<Reading> InRange(Guid objectId, EnergyType energyType, Instant fromUtc, Instant toUtc)
    {
        return context.Set<Reading>().AsNoTracking()
            .Where(reading => reading.ObjectId == objectId
                && reading.EnergyType == energyType
                && reading.StartUtc >= fromUtc
                && reading.StartUtc < toUtc);
    }
}
