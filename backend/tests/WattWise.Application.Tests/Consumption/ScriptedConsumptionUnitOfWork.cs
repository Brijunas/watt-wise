namespace WattWise.Application.Tests.Consumption;

/// <summary>A save that keeps the staged changes, or, when told to fail (<see cref="FailWith"/>), drops them and throws, as the real unit of work does.</summary>
internal sealed class ScriptedConsumptionUnitOfWork(InMemoryConsumptionObjects objects, List<string>? calls = null) : IUnitOfWork
{
    /// <summary>What the next save throws; none by default.</summary>
    public Exception? FailWith { get; set; }

    public int SaveCalls { get; private set; }

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        SaveCalls++;
        calls?.Add("Save");
        if (FailWith is not null)
        {
            objects.Discard();
            throw FailWith;
        }

        objects.Commit();
        return Task.CompletedTask;
    }
}
