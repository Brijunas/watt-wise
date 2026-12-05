using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Tests.Consumption;

/// <summary>
/// The repository port over a list: <see cref="Add"/> and <see cref="Remove"/> only stage a change, and the unit of work
/// decides at save whether it is kept (<see cref="Commit"/>) or lost (<see cref="Discard"/>), as the real one does.
/// </summary>
internal sealed class InMemoryConsumptionObjects(List<string>? calls = null) : IConsumptionObjectRepository
{
    private readonly List<ConsumptionObject> _added = [];
    private readonly List<ConsumptionObject> _removed = [];

    public List<ConsumptionObject> Stored { get; } = [];

    public Task<ConsumptionObject?> GetAsync(Guid accountId, Guid id, CancellationToken cancellationToken)
    {
        calls?.Add("Get");
        return Task.FromResult(Stored.SingleOrDefault(stored => stored.Id == id && stored.AccountId == accountId));
    }

    public Task<ConsumptionObject?> GetForUpdateAsync(Guid accountId, Guid id, CancellationToken cancellationToken)
    {
        calls?.Add("Lock");
        return Task.FromResult(Stored.SingleOrDefault(stored => stored.Id == id && stored.AccountId == accountId));
    }

    public Task<bool> NameTakenAsync(Guid accountId, string normalizedName, Guid? exceptId, CancellationToken cancellationToken)
    {
        return Task.FromResult(Stored.Any(stored =>
            stored.AccountId == accountId && stored.NormalizedName == normalizedName && stored.Id != exceptId));
    }

    public void Add(ConsumptionObject consumptionObject) => _added.Add(consumptionObject);

    public void Remove(ConsumptionObject consumptionObject) => _removed.Add(consumptionObject);

    public void Commit()
    {
        Stored.AddRange(_added);
        foreach (ConsumptionObject removed in _removed)
        {
            Stored.Remove(removed);
        }

        _added.Clear();
        _removed.Clear();
    }

    public void Discard()
    {
        _added.Clear();
        _removed.Clear();
    }
}
