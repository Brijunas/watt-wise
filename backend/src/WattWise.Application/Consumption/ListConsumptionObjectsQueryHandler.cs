using Mediator;

using WattWise.Application.Results;

namespace WattWise.Application.Consumption;

public sealed class ListConsumptionObjectsQueryHandler(IConsumptionQueries queries)
    : IQueryHandler<ListConsumptionObjectsQuery, Result<IReadOnlyList<ConsumptionObjectSummary>>>
{
    public async ValueTask<Result<IReadOnlyList<ConsumptionObjectSummary>>> Handle(
        ListConsumptionObjectsQuery query, CancellationToken cancellationToken)
    {
        return Result<IReadOnlyList<ConsumptionObjectSummary>>.Success(await queries.GetObjectsAsync(query.AccountId, cancellationToken));
    }
}
