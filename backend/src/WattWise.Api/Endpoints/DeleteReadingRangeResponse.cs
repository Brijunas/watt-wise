using System.Text.Json.Serialization;

namespace WattWise.Api.Endpoints;

/// <summary>What a range delete removed.</summary>
/// <param name="DeletedReadings">How many readings were deleted; 0 when the range held none.</param>
public sealed record DeleteReadingRangeResponse([property: JsonNumberHandling(JsonNumberHandling.Strict)] int DeletedReadings);
