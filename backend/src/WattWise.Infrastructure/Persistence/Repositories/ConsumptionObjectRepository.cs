using Microsoft.EntityFrameworkCore;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;
using WattWise.Infrastructure.Persistence.Configurations;
using WattWise.Infrastructure.Persistence.Schema;

namespace WattWise.Infrastructure.Persistence.Repositories;

internal sealed class ConsumptionObjectRepository(AppDbContext context) : IConsumptionObjectRepository
{
    private const string LockSql = "SELECT * FROM " + DatabaseSchemas.App + "." + ConsumptionObjectConfiguration.TableName
        + " WHERE id = {0} AND account_id = {1} FOR UPDATE";

    public async Task<ConsumptionObject?> GetAsync(Guid accountId, Guid id, CancellationToken cancellationToken)
    {
        return await context.Set<ConsumptionObject>()
            .SingleOrDefaultAsync(consumptionObject => consumptionObject.Id == id && consumptionObject.AccountId == accountId, cancellationToken);
    }

    public async Task<ConsumptionObject?> GetForUpdateAsync(Guid accountId, Guid id, CancellationToken cancellationToken)
    {
        // The ids are parameters; the identifiers are constants (a parameter can't name a table).
        List<ConsumptionObject> found = await context.Set<ConsumptionObject>()
            .FromSqlRaw(LockSql, id, accountId)
            .ToListAsync(cancellationToken);
        return found.SingleOrDefault();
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
