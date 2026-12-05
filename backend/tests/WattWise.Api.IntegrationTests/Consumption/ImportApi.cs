using System.Text.Json;

using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

/// <summary>What the import endpoint tests share: bodies written as text, the call, the response as one line and the stored readings as text.</summary>
internal static class ImportApi
{
    /// <summary>One series as JSON text; <paramref name="values"/> and <paramref name="estimated"/> are the contents of the arrays.</summary>
    public static string Series(string energyType, int resolution, string start, string values, string estimated = "") =>
        $$"""{"energyType":"{{energyType}}","resolutionMinutes":{{resolution}},"startUtc":"{{start}}","values":[{{values}}],"estimated":[{{estimated}}]}""";

    /// <summary>A body with the given series (JSON text each).</summary>
    public static string Body(string[] series, string policy = "overwrite", bool dryRun = false, string? power = null) =>
        $$"""{"series":[{{string.Join(",", series)}}],"conflictPolicy":"{{policy}}","dryRun":{{(dryRun ? "true" : "false")}}{{(power is null ? string.Empty : $",\"permittedPowerKw\":{power}")}}}""";

    /// <summary>A body with one hourly P+ series from 2026-01-01T00:00Z.</summary>
    public static string Hourly(string values, string policy = "overwrite", bool dryRun = false, string? power = null) =>
        Body([Series("P+", 60, "2026-01-01T00:00:00Z", values)], policy, dryRun, power);

    public static Task<HttpResponseMessage> ImportAsync(
        AccountsApiFixture fixture, string? bearer, Guid objectId, string body, string contentType = "application/json", string? traceparent = null) =>
        fixture.PostTextAsync($"{ConsumptionApi.Path}/{objectId}/imports", bearer, body, contentType, traceparent);

    /// <summary>An object of the signed-in account, with the power as JSON text when given.</summary>
    public static Task<Guid> NewObjectAsync(AccountsApiFixture fixture, string bearer, string? power = null) =>
        ConsumptionApi.CreatedIdAsync(
            fixture, bearer, $$"""{"name":"{{Guid.NewGuid():N}}"{{(power is null ? string.Empty : $",\"permittedPowerKw\":{power}")}}}""");

    /// <summary>
    /// A 200 answer on one line: <c>dryRun|new/identical/differing/manual/written|samples|power change</c>, the samples as
    /// <c>type start resolution stored-&gt;file source</c> joined with a semicolon, the change as <c>from-&gt;to</c> or <c>null</c>.
    /// </summary>
    // characterization: backend/docs/features/consumption-api.md:85 (a sample's startUtc is ISO 8601 with +00:00; a stored value keeps the column's scale, so 2.000)
    public static async Task<string> SummaryAsync(HttpResponseMessage response)
    {
        Assert.Equal(System.Net.HttpStatusCode.OK, response.StatusCode);
        JsonElement body = await ConsumptionApi.ReadAsync(response);
        string samples = string.Join(
            ";",
            body.GetProperty("samples").EnumerateArray().Select(sample =>
                $"{sample.GetProperty("energyType").GetString()} {sample.GetProperty("startUtc").GetString()} {sample.GetProperty("resolutionMinutes").GetRawText()} "
                + $"{sample.GetProperty("storedKwh").GetRawText()}->{sample.GetProperty("fileKwh").GetRawText()} {sample.GetProperty("storedSource").GetString()}"));
        JsonElement change = body.GetProperty("permittedPowerChange");
        string power = change.ValueKind == JsonValueKind.Null
            ? "null"
            : $"{change.GetProperty("fromKw").GetRawText()}->{change.GetProperty("toKw").GetRawText()}";
        return $"{body.GetProperty("dryRun").GetBoolean()}|{body.GetProperty("newReadings").GetInt32()}/{body.GetProperty("identicalReadings").GetInt32()}"
            + $"/{body.GetProperty("differingReadings").GetInt32()}/{body.GetProperty("differingManualReadings").GetInt32()}/{body.GetProperty("writtenReadings").GetInt32()}"
            + $"|{samples}|{power}";
    }

    /// <summary>The object's readings as <c>P+ 2026-01-01T00:15Z 15 1.500 imported measured</c> joined with a semicolon, ordered by type then start.</summary>
    // characterization: backend/docs/features/consumption.md:49 (kWh is numeric(12,3), so it is read back as 1.500)
    public static Task<string> RowsAsync(AccountsApiFixture fixture, Guid objectId) =>
        fixture.ScalarAsync($"""
            SELECT coalesce(string_agg(
                energy_type || ' ' || to_char(start_utc AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI"Z"') || ' ' || duration_minutes || ' ' || kwh::text || ' ' || source || ' ' || quality,
                ';' ORDER BY energy_type, start_utc), '') AS "Value"
            FROM app.readings WHERE object_id = {objectId}
            """);

    /// <summary>The row versions (<c>xmin</c>) of the object's readings in the same order: a row written again gets a new one.</summary>
    public static Task<string> VersionsAsync(AccountsApiFixture fixture, Guid objectId) =>
        fixture.ScalarAsync($"""
            SELECT coalesce(string_agg(xmin::text, ',' ORDER BY energy_type, start_utc), '') AS "Value"
            FROM app.readings WHERE object_id = {objectId}
            """);

    /// <summary>The object's permitted power as text, <c>null</c> when none.</summary>
    public static Task<string> PowerAsync(AccountsApiFixture fixture, Guid objectId) =>
        fixture.ScalarAsync($"""SELECT coalesce(permitted_power_kw::text, 'null') AS "Value" FROM app.consumption_objects WHERE id = {objectId}""");
}
