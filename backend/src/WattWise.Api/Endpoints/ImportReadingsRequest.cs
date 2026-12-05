using System.Text.Json.Serialization;

using WattWise.Api.Json;
using WattWise.Domain.Consumption;

namespace WattWise.Api.Endpoints;

/// <summary>The body of an import. Every member is required except <paramref name="PermittedPowerKw"/>; an unknown member, a duplicate key, a quoted number or a name in the wrong case is rejected.</summary>
/// <param name="Series">One or two series with distinct energy types.</param>
/// <param name="ConflictPolicy"><c>"overwrite"</c> or <c>"fillMissing"</c>.</param>
/// <param name="DryRun"><c>true</c> to count what would happen and write nothing.</param>
/// <param name="PermittedPowerKw">The file's permitted power in kW, greater than 0 with at most 3 decimals; <c>null</c> or missing leaves the object's power alone.</param>
public sealed record ImportReadingsRequest(
    ImportSeriesRequest[] Series,
    [property: JsonConverter(typeof(ConflictPolicyJsonConverter))] ConflictPolicy ConflictPolicy,
    bool DryRun,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] decimal? PermittedPowerKw = null)
{
    /// <summary>Never prints the series.</summary>
    public override string ToString()
    {
        return $"ImportReadingsRequest {{ Series = {Series.Length}, ConflictPolicy = {ConflictPolicy}, DryRun = {DryRun} }}";
    }
}
