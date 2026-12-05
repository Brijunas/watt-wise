using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Tests.Consumption;

/// <summary>The readings port over a list that applies a replace at once and records each call as <c>Read P+</c> or <c>Replace P+ del=N ins=M</c>.</summary>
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

    public Task ReplaceAsync(
        Guid objectId, EnergyType energyType, IReadOnlyCollection<Instant> deleteStarts, IReadOnlyCollection<Reading> inserts, CancellationToken cancellationToken)
    {
        calls.Add($"Replace {EnergyTypeCodes.ToCode(energyType)} del={deleteStarts.Count} ins={inserts.Count}");
        Stored.RemoveAll(reading => reading.ObjectId == objectId && reading.EnergyType == energyType && deleteStarts.Contains(reading.StartUtc));
        Stored.AddRange(inserts);
        return Task.CompletedTask;
    }
}
