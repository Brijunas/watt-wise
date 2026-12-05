using NodaTime;

using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

/// <summary>
/// The readings of an object, written in bulk. Readings are not an aggregate of their own to load and save: an import replaces
/// thousands at once, under the object's row lock ([IConsumptionObjectRepository.GetForUpdateAsync]).
/// </summary>
public interface IReadingRepository
{
    /// <summary>
    /// The stored readings of one energy type that overlap the span from <paramref name="fromUtc"/> up to <paramref name="toUtc"/>:
    /// those that start before <paramref name="toUtc"/> and end after <paramref name="fromUtc"/>, so an hour that starts before
    /// <paramref name="fromUtc"/> is included. Read without tracking.
    /// </summary>
    Task<IReadOnlyList<Reading>> GetOverlappingAsync(
        Guid objectId, EnergyType energyType, Instant fromUtc, Instant toUtc, CancellationToken cancellationToken);

    /// <summary>
    /// Deletes the readings of the energy type that start at <paramref name="deleteStarts"/>, then inserts <paramref name="inserts"/>,
    /// on the open transaction. The caller holds the object's lock.
    /// </summary>
    Task ReplaceAsync(
        Guid objectId, EnergyType energyType, IReadOnlyCollection<Instant> deleteStarts, IReadOnlyCollection<Reading> inserts, CancellationToken cancellationToken);
}
