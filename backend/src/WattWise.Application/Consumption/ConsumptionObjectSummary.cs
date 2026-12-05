namespace WattWise.Application.Consumption;

/// <summary>A consumption object as the use cases return it.</summary>
/// <param name="Id">The object's id.</param>
/// <param name="Name">The name, trimmed.</param>
/// <param name="PermittedPowerKw">The permitted power in kW; <c>null</c> when not set.</param>
public sealed record ConsumptionObjectSummary(Guid Id, string Name, decimal? PermittedPowerKw);
