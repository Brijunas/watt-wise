using WattWise.Application.Consumption;

namespace WattWise.Application.Tests.Consumption;

/// <summary>The read port: the summaries it holds per account.</summary>
internal sealed class FakeConsumptionQueries : IConsumptionQueries
{
    public Dictionary<Guid, IReadOnlyList<ConsumptionObjectSummary>> ByAccount { get; } = [];

    public Task<IReadOnlyList<ConsumptionObjectSummary>> GetObjectsAsync(Guid accountId, CancellationToken cancellationToken)
    {
        return Task.FromResult(ByAccount.TryGetValue(accountId, out IReadOnlyList<ConsumptionObjectSummary>? summaries) ? summaries : []);
    }
}
