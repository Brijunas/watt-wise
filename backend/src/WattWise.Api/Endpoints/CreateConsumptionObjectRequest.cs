using System.Text.Json.Serialization;

namespace WattWise.Api.Endpoints;

/// <param name="Name">The object's name, 1 to 60 characters after trimming, unique per account ignoring case.</param>
/// <param name="PermittedPowerKw">The permitted power in kW, greater than 0 with at most 3 decimals; <c>null</c> or missing for none. A quoted number is rejected.</param>
public sealed record CreateConsumptionObjectRequest(
    string? Name,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] decimal? PermittedPowerKw);
