using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Tests.Consumption;

/// <summary>
/// The readings port over a list that applies a change at once and records each call as <c>Read P+</c>, <c>Replace P+ del=N ins=M</c>,
/// <c>Update P+</c>, <c>Delete P+</c> or <c>DeleteRange P+</c>.
/// </summary>
internal sealed class InMemoryReadings(List<string> calls) : IReadingRepository
{
    public List<Reading> Stored { get; } = [];

    public Task<IReadOnlyList<Reading>> GetOverlappingAsync(
        Guid objectId, EnergyType energyType, Instant fromUtc, Instant toUtc, CancellationToken cancellationToken)
    {
        calls.Add($"Read {EnergyTypeCodes.ToCode(energyType)}");
        IReadOnlyList<Reading> found =
        [
            .. Stored
                .Where(reading => reading.ObjectId == objectId && reading.EnergyType == energyType)
                .Where(reading => reading.StartUtc < toUtc && reading.StartUtc + Duration.FromMinutes(reading.DurationMinutes) > fromUtc)
                .OrderBy(reading => reading.StartUtc),
        ];
        return Task.FromResult(found);
    }

    public Task<Reading?> UpdateKwhAsync(
        Guid objectId, EnergyType energyType, Instant startUtc, decimal kwh, CancellationToken cancellationToken)
    {
        calls.Add($"Update {EnergyTypeCodes.ToCode(energyType)}");
        Reading? existing = Stored.SingleOrDefault(reading => reading.ObjectId == objectId && reading.EnergyType == energyType && reading.StartUtc == startUtc);
        if (existing is null)
        {
            return Task.FromResult<Reading?>(null);
        }

        Reading updated = Reading.Create(objectId, energyType, startUtc, existing.DurationMinutes, kwh, ReadingSource.Manual, ReadingQuality.Measured);
        Stored[Stored.IndexOf(existing)] = updated;
        return Task.FromResult<Reading?>(updated);
    }

    public Task<bool> DeleteAsync(Guid objectId, EnergyType energyType, Instant startUtc, CancellationToken cancellationToken)
    {
        calls.Add($"Delete {EnergyTypeCodes.ToCode(energyType)}");
        int removed = Stored.RemoveAll(reading => reading.ObjectId == objectId && reading.EnergyType == energyType && reading.StartUtc == startUtc);
        return Task.FromResult(removed > 0);
    }

    public Task<int> DeleteRangeAsync(Guid objectId, EnergyType energyType, Instant fromUtc, Instant toUtc, CancellationToken cancellationToken)
    {
        calls.Add($"DeleteRange {EnergyTypeCodes.ToCode(energyType)}");
        int removed = Stored.RemoveAll(reading =>
            reading.ObjectId == objectId && reading.EnergyType == energyType && reading.StartUtc >= fromUtc && reading.StartUtc < toUtc);
        return Task.FromResult(removed);
    }

    public Task ReplaceAsync(
        Guid objectId, EnergyType energyType, IReadOnlyCollection<Instant> deleteStarts, IReadOnlyCollection<Reading> inserts, CancellationToken cancellationToken)
    {
        calls.Add($"Replace {EnergyTypeCodes.ToCode(energyType)} del={deleteStarts.Count} ins={inserts.Count}");
        Stored.RemoveAll(reading => reading.ObjectId == objectId && reading.EnergyType == energyType && deleteStarts.Contains(reading.StartUtc));
        Stored.AddRange(inserts);
        return Task.CompletedTask;
    }
}
