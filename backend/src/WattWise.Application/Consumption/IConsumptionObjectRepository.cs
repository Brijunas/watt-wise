using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

public interface IConsumptionObjectRepository
{
    /// <summary>The account's object with this id; <c>null</c> when it is unknown or belongs to another account.</summary>
    Task<ConsumptionObject?> GetAsync(Guid accountId, Guid id, CancellationToken cancellationToken);

    /// <summary>
    /// The same as <see cref="GetAsync"/>, tracked, and locks the object's row until the transaction ends, so an import, a
    /// delete or an update of the object waits for it. Call it inside a transaction.
    /// </summary>
    Task<ConsumptionObject?> GetForUpdateAsync(Guid accountId, Guid id, CancellationToken cancellationToken);

    /// <summary>Whether the account has an object with this normalized name, leaving out the object <paramref name="exceptId"/> when given.</summary>
    Task<bool> NameTakenAsync(Guid accountId, string normalizedName, Guid? exceptId, CancellationToken cancellationToken);

    void Add(ConsumptionObject consumptionObject);

    void Remove(ConsumptionObject consumptionObject);
}
