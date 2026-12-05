namespace WattWise.Application.Consumption;

public interface IConsumptionQueries
{
    /// <summary>The account's consumption objects in creation order (by id, a version 7 GUID).</summary>
    Task<IReadOnlyList<ConsumptionObjectSummary>> GetObjectsAsync(Guid accountId, CancellationToken cancellationToken);
}
