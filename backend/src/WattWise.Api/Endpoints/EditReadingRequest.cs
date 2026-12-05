using System.Text.Json.Serialization;

using WattWise.Api.Json;
using WattWise.Domain.Consumption;

namespace WattWise.Api.Endpoints;

/// <summary>The body of editing one reading's kWh. Every member is required; an unknown member, a duplicate key, a quoted number or a name in the wrong case is rejected.</summary>
/// <param name="EnergyType"><c>"P+"</c> or <c>"P-"</c>.</param>
/// <param name="StartUtc">The start of the reading, written in UTC (<c>Z</c> or <c>+00:00</c>).</param>
/// <param name="Kwh">The new kWh, from 0 to 999999999.999 with at most 3 decimals.</param>
public sealed record EditReadingRequest(
    [property: JsonConverter(typeof(EnergyTypeJsonConverter))] EnergyType EnergyType,
    DateTimeOffset StartUtc,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] decimal Kwh)
{
    /// <summary>Never prints the kWh.</summary>
    public override string ToString()
    {
        return $"EditReadingRequest {{ EnergyType = {EnergyType} }}";
    }
}
