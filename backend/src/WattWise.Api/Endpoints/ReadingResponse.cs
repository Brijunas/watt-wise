using System.Text.Json.Serialization;

using WattWise.Api.Json;
using WattWise.Domain.Consumption;

namespace WattWise.Api.Endpoints;

/// <summary>One stored reading.</summary>
/// <param name="StartUtc">The start of the slot, ISO 8601 with <c>+00:00</c>.</param>
/// <param name="ResolutionMinutes">The slot length: 15 or 60.</param>
/// <param name="Kwh">The kWh, a JSON number.</param>
/// <param name="Source"><c>"imported"</c> or <c>"manual"</c>.</param>
/// <param name="Quality"><c>"measured"</c> or <c>"estimated"</c>.</param>
public sealed record ReadingResponse(
    DateTimeOffset StartUtc,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] int ResolutionMinutes,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] decimal Kwh,
    [property: JsonConverter(typeof(ReadingSourceJsonConverter))] ReadingSource Source,
    [property: JsonConverter(typeof(ReadingQualityJsonConverter))] ReadingQuality Quality)
{
    /// <summary>Never prints the kWh.</summary>
    public override string ToString()
    {
        return $"ReadingResponse {{ ResolutionMinutes = {ResolutionMinutes}, Source = {Source}, Quality = {Quality} }}";
    }
}
