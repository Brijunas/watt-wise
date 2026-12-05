using System.Net;
using System.Text.Json;

using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

public class ConsumptionImportIsolationTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>Everything of a 404 answer but its trace id, which differs per request.</summary>
    private static async Task<string> NotFoundAnswerAsync(HttpResponseMessage response)
    {
        JsonElement problem = await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.NotFound, "Consumption.ObjectNotFound", Token);
        return string.Join("|", problem.EnumerateObject().Where(property => property.Name != "traceId").Select(property => $"{property.Name}={property.Value.GetRawText()}"));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Importing_into_another_accounts_object_answers_exactly_like_an_unknown_id(bool dryRun)
    {
        (_, string owner) = await ConsumptionApi.SignedInAccountAsync(fixture);
        (_, string intruder) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid foreignId = await ImportApi.NewObjectAsync(fixture, owner, "5");

        using HttpResponseMessage foreign = await ImportApi.ImportAsync(fixture, intruder, foreignId, ImportApi.Hourly("1,2", dryRun: dryRun, power: "9"));
        using HttpResponseMessage unknown = await ImportApi.ImportAsync(fixture, intruder, Guid.NewGuid(), ImportApi.Hourly("1,2", dryRun: dryRun, power: "9"));

        Assert.Equal(await NotFoundAnswerAsync(unknown), await NotFoundAnswerAsync(foreign));
    }

    [Fact]
    public async Task A_refused_import_into_another_accounts_object_changes_nothing_of_it()
    {
        (_, string owner) = await ConsumptionApi.SignedInAccountAsync(fixture);
        (_, string intruder) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid foreignId = await ImportApi.NewObjectAsync(fixture, owner, "5");
        using HttpResponseMessage seeded = await ImportApi.ImportAsync(fixture, owner, foreignId, ImportApi.Hourly("1,2"));

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, intruder, foreignId, ImportApi.Hourly("8,9,10", power: "9"));

        Assert.Equal(
            ("P+ 2026-01-01T00:00Z 60 1.000 imported measured;P+ 2026-01-01T01:00Z 60 2.000 imported measured|5"),
            $"{await ImportApi.RowsAsync(fixture, foreignId)}|{await ImportApi.PowerAsync(fixture, foreignId)}");
    }

    [Fact]
    public async Task An_unknown_object_with_an_invalid_body_is_still_a_validation_error_not_a_404()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, Guid.NewGuid(), ImportApi.Hourly("-1"));

        await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "Validation.Failed", Token);
    }

    [Fact]
    public async Task Importing_with_no_token_is_a_401_challenging_for_Bearer()
    {
        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, null, Guid.NewGuid(), ImportApi.Hourly("1"));

        await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.Unauthorized, "General.Unauthorized", Token);
        Assert.Equal("Bearer", string.Join(", ", response.Headers.WwwAuthenticate.Select(challenge => challenge.ToString())));
    }
}
