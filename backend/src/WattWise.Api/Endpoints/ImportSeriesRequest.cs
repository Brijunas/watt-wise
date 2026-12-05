using System.Text.Json.Serialization;

using WattWise.Api.Json;
using WattWise.Domain.Consumption;

namespace WattWise.Api.Endpoints;

/// <summary>The readings of one energy type. Every member is required.</summary>
/// <param name="EnergyType"><c>"P+"</c> or <c>"P-"</c>; the two series of an import differ in it.</param>
/// <param name="ResolutionMinutes">The slot length: 15 or 60.</param>
/// <param name="StartUtc">The start of the first slot, written in UTC (<c>Z</c> or <c>+00:00</c>) and aligned to the resolution.</param>
/// <param name="Values">The kWh of each slot, from 0 to 999999999.999 with at most 3 decimals; <c>null</c> for a slot with no reading. At least one is not null.</param>
/// <param name="Estimated">The strictly ascending indexes of the estimated slots in <paramref name="Values"/>, each a slot that is not null; empty when none.</param>
public sealed record ImportSeriesRequest(
    [property: JsonConverter(typeof(EnergyTypeJsonConverter))] EnergyType EnergyType,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] int ResolutionMinutes,
    DateTimeOffset StartUtc,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] decimal?[] Values,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] int[] Estimated)
{
    /// <summary>Never prints the values.</summary>
    public override string ToString()
    {
        return $"ImportSeriesRequest {{ EnergyType = {EnergyType}, ResolutionMinutes = {ResolutionMinutes} }}";
    }
}
