using System.Text.Json.Serialization;

using WattWise.Api.Json;
using WattWise.Domain.Consumption;

namespace WattWise.Api.Endpoints;

/// <summary>The body of adding one reading. Every member is required; an unknown member, a duplicate key, a quoted number or a name in the wrong case is rejected.</summary>
/// <param name="EnergyType"><c>"P+"</c> or <c>"P-"</c>.</param>
/// <param name="StartUtc">The start of the slot, written in UTC (<c>Z</c> or <c>+00:00</c>) and aligned to the resolution.</param>
/// <param name="ResolutionMinutes">The slot length: 15 or 60.</param>
/// <param name="Kwh">From 0 to 999999999.999 with at most 3 decimals.</param>
/// <param name="ConflictPolicy"><c>"overwrite"</c> or <c>"fillMissing"</c>: what to do when stored readings overlap the slot.</param>
public sealed record AddReadingRequest(
    [property: JsonConverter(typeof(EnergyTypeJsonConverter))] EnergyType EnergyType,
    DateTimeOffset StartUtc,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] int ResolutionMinutes,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] decimal Kwh,
    [property: JsonConverter(typeof(ConflictPolicyJsonConverter))] ConflictPolicy ConflictPolicy)
{
    /// <summary>Never prints the kWh.</summary>
    public override string ToString()
    {
        return $"AddReadingRequest {{ EnergyType = {EnergyType}, ResolutionMinutes = {ResolutionMinutes}, ConflictPolicy = {ConflictPolicy} }}";
    }
}
