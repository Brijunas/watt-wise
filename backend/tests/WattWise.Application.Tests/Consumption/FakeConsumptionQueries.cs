using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Tests.Consumption;

/// <summary>The read port: the object summaries it holds per account and the readings it holds, filtered and ordered as the real queries do.</summary>
internal sealed class FakeConsumptionQueries : IConsumptionQueries
{
    public Dictionary<Guid, IReadOnlyList<ConsumptionObjectSummary>> ByAccount { get; } = [];

    public List<Reading> Readings { get; } = [];

    /// <summary>The page requests received, each as <c>P+ from to after limit</c> (<c>-</c> for no cursor).</summary>
    public List<string> PageRequests { get; } = [];

    public Task<IReadOnlyList<ReadingSummary>> GetReadingsPageAsync(
        Guid objectId, EnergyType energyType, Instant fromUtc, Instant toUtc, Instant? afterUtc, int limit, CancellationToken cancellationToken)
    {
        PageRequests.Add($"{EnergyTypeCodes.ToCode(energyType)} {fromUtc} {toUtc} {(afterUtc is { } after ? after.ToString() : "-")} {limit}");
        IReadOnlyList<ReadingSummary> page =
        [
            .. InRange(objectId, energyType, fromUtc, toUtc)
                .Where(reading => afterUtc is null || reading.StartUtc > afterUtc)
                .OrderBy(reading => reading.StartUtc)
                .Take(limit)
                .Select(reading => new ReadingSummary(reading.StartUtc, reading.DurationMinutes, reading.Kwh, reading.Source, reading.Quality)),
        ];
        return Task.FromResult(page);
    }

    public Task<int> CountReadingsAsync(Guid objectId, EnergyType energyType, Instant fromUtc, Instant toUtc, CancellationToken cancellationToken) =>
        Task.FromResult(InRange(objectId, energyType, fromUtc, toUtc).Count());

    public Task<ReadingExtent> GetReadingExtentAsync(Guid objectId, EnergyType energyType, CancellationToken cancellationToken)
    {
        Instant[] starts = [.. Readings.Where(reading => reading.ObjectId == objectId && reading.EnergyType == energyType).Select(reading => reading.StartUtc)];
        return Task.FromResult(starts.Length == 0 ? new ReadingExtent(null, null) : new ReadingExtent(starts.Min(), starts.Max()));
    }

    public Task<IReadOnlyList<ConsumptionObjectSummary>> GetObjectsAsync(Guid accountId, CancellationToken cancellationToken)
    {
        return Task.FromResult(ByAccount.TryGetValue(accountId, out IReadOnlyList<ConsumptionObjectSummary>? summaries) ? summaries : []);
    }

    private IEnumerable<Reading> InRange(Guid objectId, EnergyType energyType, Instant fromUtc, Instant toUtc) =>
        Readings.Where(reading => reading.ObjectId == objectId && reading.EnergyType == energyType && reading.StartUtc >= fromUtc && reading.StartUtc < toUtc);
}
