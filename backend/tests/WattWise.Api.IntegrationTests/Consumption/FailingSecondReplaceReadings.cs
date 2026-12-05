using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;

namespace WattWise.Api.IntegrationTests.Consumption;

/// <summary>The real readings port, except that its second <c>ReplaceAsync</c> throws: the first series is already written when the import fails.</summary>
internal sealed class FailingSecondReplaceReadings(IReadingRepository inner, int[] replaceCalls) : IReadingRepository
{
    public Task<IReadOnlyList<Reading>> GetOverlappingAsync(
        Guid objectId, EnergyType energyType, Instant fromUtc, Instant toUtc, CancellationToken cancellationToken) =>
        inner.GetOverlappingAsync(objectId, energyType, fromUtc, toUtc, cancellationToken);

    public async Task ReplaceAsync(
        Guid objectId, EnergyType energyType, IReadOnlyCollection<Instant> deleteStarts, IReadOnlyCollection<Reading> inserts, CancellationToken cancellationToken)
    {
        replaceCalls[0]++;
        if (replaceCalls[0] == 2)
        {
            throw new InvalidOperationException("The second series failed on purpose.");
        }

        await inner.ReplaceAsync(objectId, energyType, deleteStarts, inserts, cancellationToken);
    }
}
