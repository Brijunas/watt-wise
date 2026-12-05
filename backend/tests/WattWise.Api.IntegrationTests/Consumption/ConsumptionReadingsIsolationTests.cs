using System.Net;
using System.Text.Json;

using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

public class ConsumptionReadingsIsolationTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    private const string Rows = "P+ 2026-01-01T00:00Z 60 1.000 imported measured;P+ 2026-01-01T01:00Z 60 2.000 imported measured";

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static Task<HttpResponseMessage> CallAsync(AccountsApiFixture fixture, string call, string? bearer, Guid id) =>
        call switch
        {
            "list" => ReadingsApi.ListAsync(fixture, bearer, id, ReadingsApi.RangeQuery("2026-01-01", "2026-01-02")),
            "add" => ReadingsApi.AddAsync(fixture, bearer, id, ReadingsApi.AddBody("2026-01-01T00:00:00Z", 60, "9")),
            "edit" => ReadingsApi.EditAsync(fixture, bearer, id, ReadingsApi.EditBody("2026-01-01T00:00:00Z", "9")),
            "delete" => ReadingsApi.DeleteAsync(fixture, bearer, id, "energyType=P%2B&startUtc=2026-01-01T00:00:00Z"),
            "range" => ReadingsApi.DeleteRangeAsync(fixture, bearer, id, ReadingsApi.RangeQuery("2026-01-01", "2026-01-02")),
            _ => throw new ArgumentOutOfRangeException(nameof(call)),
        };

    /// <summary>Everything of a 404 answer but its trace id, which differs per request.</summary>
    private static async Task<string> NotFoundAnswerAsync(HttpResponseMessage response)
    {
        JsonElement problem = await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.NotFound, "Consumption.ObjectNotFound", Token);
        return string.Join("|", problem.EnumerateObject().Where(property => property.Name != "traceId").Select(property => $"{property.Name}={property.Value.GetRawText()}"));
    }

    [Theory]
    [InlineData("list")]
    [InlineData("add")]
    [InlineData("edit")]
    [InlineData("delete")]
    [InlineData("range")]
    public async Task Another_accounts_object_answers_exactly_like_an_unknown_id_and_its_readings_stay(string call)
    {
        (_, string owner) = await ConsumptionApi.SignedInAccountAsync(fixture);
        (_, string intruder) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid foreignId = await ImportApi.NewObjectAsync(fixture, owner);
        await ReadingsApi.SeedHourlyAsync(fixture, owner, foreignId, "2026-01-01T00:00:00Z", 1);
        using HttpResponseMessage more = await ImportApi.ImportAsync(
            fixture, owner, foreignId, ImportApi.Body([ImportApi.Series("P+", 60, "2026-01-01T01:00:00Z", "2")]));

        using HttpResponseMessage foreign = await CallAsync(fixture, call, intruder, foreignId);
        using HttpResponseMessage unknown = await CallAsync(fixture, call, intruder, Guid.NewGuid());

        Assert.Equal(
            (await NotFoundAnswerAsync(unknown), Rows),
            (await NotFoundAnswerAsync(foreign), await ImportApi.RowsAsync(fixture, foreignId)));
    }

    [Theory]
    [InlineData("list")]
    [InlineData("add")]
    [InlineData("edit")]
    [InlineData("delete")]
    [InlineData("range")]
    public async Task A_request_with_no_token_is_a_401_challenging_for_Bearer(string call)
    {
        using HttpResponseMessage response = await CallAsync(fixture, call, null, Guid.NewGuid());

        await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.Unauthorized, "General.Unauthorized", Token);
        Assert.Equal("Bearer", string.Join(", ", response.Headers.WwwAuthenticate.Select(challenge => challenge.ToString())));
    }
}
