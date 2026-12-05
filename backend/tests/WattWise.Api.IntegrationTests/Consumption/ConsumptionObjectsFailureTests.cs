using System.Net;
using System.Text.Json;

using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

public class ConsumptionObjectsFailureTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static string ErrorKeys(JsonElement problem) =>
        string.Join(",", problem.GetProperty("errors").EnumerateObject().Select(property => property.Name));

    [Fact]
    public async Task Creating_a_name_the_account_has_in_other_letters_answers_409()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Šilas namas"}""");

        using HttpResponseMessage response = await ConsumptionApi.CreateAsync(fixture, bearer, """{"name":" ŠILAS NAMAS "}""");

        await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.Conflict, "Consumption.NameTaken", Token);
    }

    [Fact]
    public async Task A_refused_duplicate_leaves_the_list_as_it_was()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Home","permittedPowerKw":5}""");
        using HttpResponseMessage refused = await ConsumptionApi.CreateAsync(fixture, bearer, """{"name":"HOME","permittedPowerKw":9}""");

        Assert.Equal("Home|5", await ConsumptionApi.ListedAsync(fixture, bearer));
    }

    [Fact]
    public async Task Renaming_an_object_to_the_name_of_another_of_the_account_answers_409()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Cabin"}""");
        Guid id = await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Home","permittedPowerKw":5}""");

        using HttpResponseMessage response = await ConsumptionApi.UpdateAsync(fixture, bearer, id, """{"name":"CABIN","permittedPowerKw":9}""");

        await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.Conflict, "Consumption.NameTaken", Token);
    }

    [Fact]
    public async Task A_refused_rename_leaves_the_object_as_it_was()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Cabin"}""");
        Guid id = await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Home","permittedPowerKw":5}""");
        using HttpResponseMessage refused = await ConsumptionApi.UpdateAsync(fixture, bearer, id, """{"name":"CABIN","permittedPowerKw":9}""");

        Assert.Equal("Cabin|null,Home|5", await ConsumptionApi.ListedAsync(fixture, bearer));
    }

    [Theory]
    [InlineData("""{"name":""}""", "name")]
    [InlineData("""{"name":"   "}""", "name")]
    [InlineData("""{"name":null}""", "name")]
    [InlineData("""{}""", "name")]
    [InlineData("""{"name":"Home","permittedPowerKw":0}""", "permittedPowerKw")]
    [InlineData("""{"name":"Home","permittedPowerKw":-2}""", "permittedPowerKw")]
    [InlineData("""{"name":"Home","permittedPowerKw":1.2345}""", "permittedPowerKw")]
    [InlineData("""{"name":"","permittedPowerKw":0}""", "name,permittedPowerKw")]
    public async Task Creating_with_an_invalid_body_answers_400_with_the_camel_case_names_of_the_wrong_fields(string json, string expectedKeys)
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);

        using HttpResponseMessage response = await ConsumptionApi.CreateAsync(fixture, bearer, json);

        JsonElement problem = await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "Validation.Failed", Token);
        Assert.Equal(expectedKeys, ErrorKeys(problem));
    }

    [Fact]
    public async Task Creating_with_no_body_answers_400_for_the_name()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);

        using HttpResponseMessage response = await fixture.SendAsync(HttpMethod.Post, ConsumptionApi.Path, bearer: bearer);

        JsonElement problem = await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "Validation.Failed", Token);
        Assert.Equal("name", ErrorKeys(problem));
    }

    [Fact]
    public async Task An_invalid_creation_stores_no_object()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        using HttpResponseMessage rejected = await ConsumptionApi.CreateAsync(fixture, bearer, """{"name":"Home","permittedPowerKw":0}""");

        Assert.Equal(string.Empty, await ConsumptionApi.ListedAsync(fixture, bearer));
    }

    [Fact]
    public async Task Updating_with_an_invalid_body_answers_400_for_the_wrong_field_and_changes_nothing()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Home","permittedPowerKw":5}""");

        using HttpResponseMessage response = await ConsumptionApi.UpdateAsync(fixture, bearer, id, """{"name":"Cabin","permittedPowerKw":1.2345}""");

        JsonElement problem = await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "Validation.Failed", Token);
        Assert.Equal(("permittedPowerKw", "Home|5"), (ErrorKeys(problem), await ConsumptionApi.ListedAsync(fixture, bearer)));
    }

    [Fact]
    public async Task Creating_with_a_quoted_power_answers_400_and_stores_nothing()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);

        using HttpResponseMessage response = await ConsumptionApi.CreateAsync(fixture, bearer, """{"name":"Home","permittedPowerKw":"5"}""");

        await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "General.BadRequest", Token);
        Assert.Equal(string.Empty, await ConsumptionApi.ListedAsync(fixture, bearer));
    }

    [Fact]
    public async Task Updating_with_a_quoted_power_answers_400_and_changes_nothing()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Home","permittedPowerKw":5}""");

        using HttpResponseMessage response = await ConsumptionApi.UpdateAsync(fixture, bearer, id, """{"name":"Home","permittedPowerKw":"7"}""");

        await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "General.BadRequest", Token);
        Assert.Equal("Home|5", await ConsumptionApi.ListedAsync(fixture, bearer));
    }

    [Fact]
    public async Task Updating_an_unknown_id_answers_404()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);

        using HttpResponseMessage response = await ConsumptionApi.UpdateAsync(fixture, bearer, Guid.NewGuid(), """{"name":"Home"}""");

        await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.NotFound, "Consumption.ObjectNotFound", Token);
    }

    [Fact]
    public async Task Updating_with_no_body_answers_400_for_the_name()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Home"}""");

        using HttpResponseMessage response = await fixture.SendAsync(HttpMethod.Put, $"{ConsumptionApi.Path}/{id}", bearer: bearer);

        JsonElement problem = await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "Validation.Failed", Token);
        Assert.Equal(("name", "Home|null"), (ErrorKeys(problem), await ConsumptionApi.ListedAsync(fixture, bearer)));
    }

    [Fact]
    public async Task A_name_with_a_lone_surrogate_escape_answers_400_and_stores_nothing()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);

        // Sent as text: a JsonElement holding the lone surrogate can't be serialized by the test client.
        using HttpClient client = fixture.CreateClientWith(_ => { });
        client.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", bearer);
        using StringContent content = new("""{"name":"\ud800"}""", System.Text.Encoding.UTF8, "application/json");
        using HttpResponseMessage response = await client.PostAsync(ConsumptionApi.Path, content, Token);

        await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "General.BadRequest", Token);
        Assert.Equal(string.Empty, await ConsumptionApi.ListedAsync(fixture, bearer));
    }

    [Fact]
    public async Task A_name_of_60_characters_answers_201_and_is_stored()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        string name = new('a', 60);

        using HttpResponseMessage response = await ConsumptionApi.CreateAsync(fixture, bearer, $$"""{"name":"{{name}}"}""");

        Assert.Equal((HttpStatusCode.Created, $"{name}|null"), (response.StatusCode, await ConsumptionApi.ListedAsync(fixture, bearer)));
    }

    [Fact]
    public async Task A_name_of_61_characters_answers_400_for_the_name_and_stores_nothing()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);

        using HttpResponseMessage response = await ConsumptionApi.CreateAsync(fixture, bearer, $$"""{"name":"{{new string('a', 61)}}"}""");

        JsonElement problem = await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "Validation.Failed", Token);
        Assert.Equal(("name", string.Empty), (ErrorKeys(problem), await ConsumptionApi.ListedAsync(fixture, bearer)));
    }
}
