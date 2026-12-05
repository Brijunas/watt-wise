using System.Globalization;
using System.Net;
using System.Text.Json;

using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

/// <summary>What the readings endpoint tests share: the five calls with the query written as text, bodies, hourly seeds and one-line views of the answers.</summary>
internal static class ReadingsApi
{
    private static string Url(Guid objectId, string query = "", string suffix = "") =>
        $"{ConsumptionApi.Path}/{objectId}/readings{suffix}{(query.Length == 0 ? string.Empty : "?" + query)}";

    /// <summary>The query is written as text: <c>P%2B</c> is an encoded plus, a bare <c>+</c> is a space.</summary>
    public static Task<HttpResponseMessage> ListAsync(AccountsApiFixture fixture, string? bearer, Guid objectId, string query) =>
        fixture.SendAsync(HttpMethod.Get, Url(objectId, query), bearer: bearer);

    public static string RangeQuery(string from, string to, string energyType = "P%2B") => $"energyType={energyType}&from={from}&to={to}";

    public static Task<HttpResponseMessage> AddAsync(AccountsApiFixture fixture, string? bearer, Guid objectId, string body, string contentType = "application/json") =>
        fixture.SendTextAsync(HttpMethod.Post, Url(objectId), bearer, body, contentType);

    public static Task<HttpResponseMessage> EditAsync(AccountsApiFixture fixture, string? bearer, Guid objectId, string body, string contentType = "application/json") =>
        fixture.SendTextAsync(HttpMethod.Put, Url(objectId), bearer, body, contentType);

    public static Task<HttpResponseMessage> DeleteAsync(AccountsApiFixture fixture, string? bearer, Guid objectId, string query) =>
        fixture.SendAsync(HttpMethod.Delete, Url(objectId, query), bearer: bearer);

    public static Task<HttpResponseMessage> DeleteRangeAsync(AccountsApiFixture fixture, string? bearer, Guid objectId, string query) =>
        fixture.SendAsync(HttpMethod.Delete, Url(objectId, query, "/range"), bearer: bearer);

    /// <summary>An add body as text; <paramref name="kwh"/> is written as given.</summary>
    public static string AddBody(string start, int resolution, string kwh, string policy = "overwrite", string energyType = "P+") =>
        $$"""{"energyType":"{{energyType}}","startUtc":"{{start}}","resolutionMinutes":{{resolution}},"kwh":{{kwh}},"conflictPolicy":"{{policy}}"}""";

    public static string EditBody(string start, string kwh, string energyType = "P+") =>
        $$"""{"energyType":"{{energyType}}","startUtc":"{{start}}","kwh":{{kwh}}}""";

    /// <summary>Imports <paramref name="count"/> hourly P+ readings of kWh 1 from <paramref name="start"/> through the import endpoint.</summary>
    public static async Task SeedHourlyAsync(AccountsApiFixture fixture, string bearer, Guid objectId, string start, int count, string energyType = "P+")
    {
        using HttpResponseMessage response = await ImportApi.ImportAsync(
            fixture, bearer, objectId, ImportApi.Body([ImportApi.Series(energyType, 60, start, string.Join(",", Enumerable.Repeat("1", count)))]));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    /// <summary>A reading as <c>startUtc|resolution|kwh|source|quality</c>; the kWh as a number without trailing zeros, <c>none</c> for null.</summary>
    public static string Line(JsonElement reading) =>
        reading.ValueKind == JsonValueKind.Null
            ? "none"
            : $"{reading.GetProperty("startUtc").GetString()}|{reading.GetProperty("resolutionMinutes").GetInt32()}|{reading.GetProperty("kwh").GetDecimal().ToString("0.###", CultureInfo.InvariantCulture)}"
                + $"|{reading.GetProperty("source").GetString()}|{reading.GetProperty("quality").GetString()}";

    /// <summary>A page as <c>count|first reading|last reading|nextCursor|total|firstStartUtc|lastStartUtc</c> (<c>-</c> for no readings).</summary>
    public static async Task<string> PageAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        JsonElement body = await ConsumptionApi.ReadAsync(response);
        JsonElement[] readings = [.. body.GetProperty("readings").EnumerateArray()];
        return $"{readings.Length}|{(readings.Length == 0 ? "-" : Line(readings[0]))}|{(readings.Length == 0 ? "-" : Line(readings[^1]))}"
            + $"|{body.GetProperty("nextCursor").GetString() ?? "null"}|{body.GetProperty("totalReadings").GetInt32()}"
            + $"|{body.GetProperty("firstStartUtc").GetString() ?? "null"}|{body.GetProperty("lastStartUtc").GetString() ?? "null"}";
    }

    /// <summary>The keys of a 400's <c>errors</c>, sorted and joined with a comma.</summary>
    public static async Task<string> ErrorKeysAsync(HttpResponseMessage response, CancellationToken cancellationToken)
    {
        JsonElement problem = await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "Validation.Failed", cancellationToken);
        return string.Join(",", problem.GetProperty("errors").EnumerateObject().Select(property => property.Name).Order(StringComparer.Ordinal));
    }
}
