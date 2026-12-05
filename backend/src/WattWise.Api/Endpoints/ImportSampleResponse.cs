using System.Text.Json.Serialization;

using WattWise.Api.Json;
using WattWise.Domain.Consumption;

namespace WattWise.Api.Endpoints;

/// <summary>One differing group: the stored kWh against the file's. A group of mixed resolutions is shown at the hour.</summary>
/// <param name="EnergyType"><c>"P+"</c> or <c>"P-"</c>.</param>
/// <param name="StartUtc">The start of the group's slot.</param>
/// <param name="ResolutionMinutes">The length of that slot: 15 or 60.</param>
/// <param name="StoredKwh">The stored kWh (the sum when the group has several stored readings).</param>
/// <param name="FileKwh">The file's kWh (the sum when the group has several file readings).</param>
/// <param name="StoredSource"><c>"manual"</c> when any stored reading of the group is manual, else <c>"imported"</c>.</param>
public sealed record ImportSampleResponse(
    [property: JsonConverter(typeof(EnergyTypeJsonConverter))] EnergyType EnergyType,
    DateTimeOffset StartUtc,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] int ResolutionMinutes,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] decimal StoredKwh,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] decimal FileKwh,
    [property: JsonConverter(typeof(ReadingSourceJsonConverter))] ReadingSource StoredSource);
