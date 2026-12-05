using Microsoft.EntityFrameworkCore;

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
}
