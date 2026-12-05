using System.Text.Json.Serialization;

namespace WattWise.Api.Endpoints;

/// <summary>A change to the object's permitted power.</summary>
/// <param name="FromKw">The power before in kW; <c>null</c> when none was set.</param>
/// <param name="ToKw">The power after in kW.</param>
public sealed record PermittedPowerChangeResponse(
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] decimal? FromKw,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] decimal ToKw);
