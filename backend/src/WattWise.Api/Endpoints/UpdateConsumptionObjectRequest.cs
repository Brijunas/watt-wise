using System.Text.Json.Serialization;

namespace WattWise.Api.Endpoints;

/// <param name="Name">The new name, 1 to 60 characters after trimming, unique per account ignoring case.</param>
/// <param name="PermittedPowerKw">The new permitted power in kW, greater than 0 with at most 3 decimals; <c>null</c> or missing clears it. A quoted number is rejected.</param>
public sealed record UpdateConsumptionObjectRequest(
    string? Name,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] decimal? PermittedPowerKw);
