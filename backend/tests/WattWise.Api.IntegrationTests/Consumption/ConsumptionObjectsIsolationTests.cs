using System.Net;
using System.Text.Json;

using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

public class ConsumptionObjectsIsolationTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>Everything of a 404 answer but its trace id, which differs per request.</summary>
    private static async Task<string> NotFoundAnswerAsync(HttpResponseMessage response)
    {
        JsonElement problem = await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.NotFound, "Consumption.ObjectNotFound", Token);
        return string.Join("|", problem.EnumerateObject().Where(property => property.Name != "traceId").Select(property => $"{property.Name}={property.Value.GetRawText()}"));
    }

    [Fact]
    public async Task Updating_another_accounts_object_answers_exactly_like_an_unknown_id()
    {
        (_, string owner) = await ConsumptionApi.SignedInAccountAsync(fixture);
        (_, string intruder) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid foreignId = await ConsumptionApi.CreatedIdAsync(fixture, owner, """{"name":"Home"}""");

        using HttpResponseMessage foreign = await ConsumptionApi.UpdateAsync(fixture, intruder, foreignId, """{"name":"Taken"}""");
        using HttpResponseMessage unknown = await ConsumptionApi.UpdateAsync(fixture, intruder, Guid.NewGuid(), """{"name":"Taken"}""");

        Assert.Equal(await NotFoundAnswerAsync(unknown), await NotFoundAnswerAsync(foreign));
    }

    [Fact]
    public async Task Deleting_another_accounts_object_answers_exactly_like_an_unknown_id()
    {
        (_, string owner) = await ConsumptionApi.SignedInAccountAsync(fixture);
        (_, string intruder) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid foreignId = await ConsumptionApi.CreatedIdAsync(fixture, owner, """{"name":"Home"}""");

        using HttpResponseMessage foreign = await ConsumptionApi.DeleteAsync(fixture, intruder, foreignId);
        using HttpResponseMessage unknown = await ConsumptionApi.DeleteAsync(fixture, intruder, Guid.NewGuid());

        Assert.Equal(await NotFoundAnswerAsync(unknown), await NotFoundAnswerAsync(foreign));
    }

    [Fact]
    public async Task Another_accounts_failed_update_leaves_the_object_as_it_was()
    {
        (Guid ownerId, string owner) = await ConsumptionApi.SignedInAccountAsync(fixture);
        (_, string intruder) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ConsumptionApi.CreatedIdAsync(fixture, owner, """{"name":"Home","permittedPowerKw":5}""");
        using HttpResponseMessage response = await ConsumptionApi.UpdateAsync(fixture, intruder, id, """{"name":"Taken","permittedPowerKw":9}""");

        Assert.Equal($"{ownerId}|Home|home|5", await ConsumptionApi.RowOfAsync(fixture, id));
    }

    [Fact]
    public async Task Another_accounts_failed_delete_keeps_the_object()
    {
        (_, string owner) = await ConsumptionApi.SignedInAccountAsync(fixture);
        (_, string intruder) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ConsumptionApi.CreatedIdAsync(fixture, owner, """{"name":"Home","permittedPowerKw":5}""");
        using HttpResponseMessage response = await ConsumptionApi.DeleteAsync(fixture, intruder, id);

        Assert.Equal("Home|5", await ConsumptionApi.ListedAsync(fixture, owner));
    }

    [Fact]
    public async Task The_list_shows_only_the_signed_in_accounts_objects()
    {
        (_, string first) = await ConsumptionApi.SignedInAccountAsync(fixture);
        (_, string second) = await ConsumptionApi.SignedInAccountAsync(fixture);
        await ConsumptionApi.CreatedIdAsync(fixture, first, """{"name":"First home"}""");
        await ConsumptionApi.CreatedIdAsync(fixture, second, """{"name":"Second home","permittedPowerKw":7}""");

        Assert.Equal("Second home|7", await ConsumptionApi.ListedAsync(fixture, second));
    }

    [Fact]
    public async Task Two_accounts_can_each_have_an_object_with_the_same_name()
    {
        (_, string first) = await ConsumptionApi.SignedInAccountAsync(fixture);
        (_, string second) = await ConsumptionApi.SignedInAccountAsync(fixture);
        await ConsumptionApi.CreatedIdAsync(fixture, first, """{"name":"Home"}""");

        using HttpResponseMessage response = await ConsumptionApi.CreateAsync(fixture, second, """{"name":"HOME"}""");

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    [Fact]
    public async Task Renaming_to_a_name_only_another_account_has_succeeds()
    {
        (_, string first) = await ConsumptionApi.SignedInAccountAsync(fixture);
        (_, string second) = await ConsumptionApi.SignedInAccountAsync(fixture);
        await ConsumptionApi.CreatedIdAsync(fixture, first, """{"name":"Home"}""");
        Guid id = await ConsumptionApi.CreatedIdAsync(fixture, second, """{"name":"Cabin"}""");

        using HttpResponseMessage response = await ConsumptionApi.UpdateAsync(fixture, second, id, """{"name":"Home"}""");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
