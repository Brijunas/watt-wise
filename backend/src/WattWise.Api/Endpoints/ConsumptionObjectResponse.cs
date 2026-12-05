using System.Text.Json.Serialization;

namespace WattWise.Api.Endpoints;

/// <summary>One consumption object of the account.</summary>
/// <param name="Id">The object's id.</param>
/// <param name="Name">The name, trimmed.</param>
/// <param name="PermittedPowerKw">The permitted power in kW, written as a JSON number; <c>null</c> when not set.</param>
public sealed record ConsumptionObjectResponse(
    Guid Id,
    string Name,
    // Changes nothing on output; it makes the OpenAPI schema `number` instead of `number | string`.
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] decimal? PermittedPowerKw);
