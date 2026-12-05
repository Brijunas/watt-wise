namespace WattWise.Application.Consumption;

/// <summary>A change to an object's permitted power.</summary>
/// <param name="FromKw">The power before, <c>null</c> when none was set.</param>
/// <param name="ToKw">The power after.</param>
public sealed record PermittedPowerChange(decimal? FromKw, decimal ToKw);
