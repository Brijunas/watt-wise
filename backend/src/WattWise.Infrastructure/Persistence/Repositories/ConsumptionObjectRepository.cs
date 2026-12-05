using Microsoft.EntityFrameworkCore;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;

namespace WattWise.Infrastructure.Persistence.Repositories;

internal sealed class ConsumptionObjectRepository(AppDbContext context) : IConsumptionObjectRepository
{
    public async Task<ConsumptionObject?> GetAsync(Guid accountId, Guid id, CancellationToken cancellationToken)
    {
        return await context.Set<ConsumptionObject>()
            .SingleOrDefaultAsync(consumptionObject => consumptionObject.Id == id && consumptionObject.AccountId == accountId, cancellationToken);
    }

    public async Task<bool> NameTakenAsync(Guid accountId, string normalizedName, Guid? exceptId, CancellationToken cancellationToken)
    {
        return await context.Set<ConsumptionObject>().AnyAsync(
            consumptionObject => consumptionObject.AccountId == accountId
                && consumptionObject.NormalizedName == normalizedName
                && (exceptId == null || consumptionObject.Id != exceptId),
            cancellationToken);
    }

    public void Add(ConsumptionObject consumptionObject)
    {
        context.Set<ConsumptionObject>().Add(consumptionObject);
    }

    public void Remove(ConsumptionObject consumptionObject)
    {
        context.Set<ConsumptionObject>().Remove(consumptionObject);
    }
}
