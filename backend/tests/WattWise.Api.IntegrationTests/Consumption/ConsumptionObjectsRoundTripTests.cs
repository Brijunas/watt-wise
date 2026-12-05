using System.Net;

using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

public class ConsumptionObjectsRoundTripTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Creating_an_object_answers_201_with_no_Location()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);

        using HttpResponseMessage response = await ConsumptionApi.CreateAsync(fixture, bearer, """{"name":"Home","permittedPowerKw":11.5}""");

        Assert.Equal((HttpStatusCode.Created, (Uri?)null), (response.StatusCode, response.Headers.Location));
    }

    [Fact]
    public async Task A_created_object_has_exactly_the_camel_case_properties_id_name_and_permittedPowerKw()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);

        using HttpResponseMessage response = await ConsumptionApi.CreateAsync(fixture, bearer, """{"name":"Home","permittedPowerKw":11.5}""");

        System.Text.Json.JsonElement body = await ConsumptionApi.ReadAsync(response);
        Assert.Equal("id,name,permittedPowerKw", string.Join(",", body.EnumerateObject().Select(property => property.Name)));
    }

    [Fact]
    public async Task A_created_object_answers_with_its_name_and_power()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);

        using HttpResponseMessage response = await ConsumptionApi.CreateAsync(fixture, bearer, """{"name":"Home","permittedPowerKw":11.5}""");

        Assert.Equal("Home|11.5", ConsumptionApi.Shown(await ConsumptionApi.ReadAsync(response)));
    }

    [Fact]
    public async Task Creating_an_object_stores_it_for_the_account_trimmed_with_its_normalized_name()
    {
        (Guid accountId, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);

        Guid id = await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"  Šilas Namas ","permittedPowerKw":11.5}""");

        Assert.Equal($"{accountId}|Šilas Namas|šilas namas|11.5", await ConsumptionApi.RowOfAsync(fixture, id));
    }

    [Theory]
    [InlineData("""{"name":"Home"}""")]
    [InlineData("""{"name":"Home","permittedPowerKw":null}""")]
    public async Task Creating_an_object_with_no_power_answers_null_for_it(string json)
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);

        using HttpResponseMessage response = await ConsumptionApi.CreateAsync(fixture, bearer, json);

        Assert.Equal("Home|null", ConsumptionApi.Shown(await ConsumptionApi.ReadAsync(response)));
    }

    [Fact]
    public async Task The_list_has_the_accounts_objects_in_the_order_they_were_created()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Zeta","permittedPowerKw":1}""");
        await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Alpha"}""");
        await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Mid","permittedPowerKw":2.5}""");

        Assert.Equal("Zeta|1,Alpha|null,Mid|2.5", await ConsumptionApi.ListedAsync(fixture, bearer));
    }

    [Fact]
    public async Task A_new_account_has_an_empty_list()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);

        using HttpResponseMessage response = await ConsumptionApi.ListAsync(fixture, bearer);

        Assert.Equal((HttpStatusCode.OK, "[]"), (response.StatusCode, await response.Content.ReadAsStringAsync(Token)));
    }

    [Fact]
    public async Task Updating_an_object_answers_200_with_the_new_name_and_power_and_replaces_the_row()
    {
        (Guid accountId, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Home","permittedPowerKw":5}""");

        using HttpResponseMessage response = await ConsumptionApi.UpdateAsync(fixture, bearer, id, """{"name":" Summer House ","permittedPowerKw":3.25}""");

        System.Text.Json.JsonElement body = await ConsumptionApi.ReadAsync(response);
        Assert.Equal(
            (HttpStatusCode.OK, id, "Summer House|3.25", $"{accountId}|Summer House|summer house|3.25"),
            (response.StatusCode, ConsumptionApi.IdOf(body), ConsumptionApi.Shown(body), await ConsumptionApi.RowOfAsync(fixture, id)));
    }

    [Theory]
    [InlineData("""{"name":"Home"}""")]
    [InlineData("""{"name":"Home","permittedPowerKw":null}""")]
    public async Task Updating_with_no_power_clears_it(string json)
    {
        (Guid accountId, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Home","permittedPowerKw":5}""");

        using HttpResponseMessage response = await ConsumptionApi.UpdateAsync(fixture, bearer, id, json);

        Assert.Equal(
            ("Home|null", $"{accountId}|Home|home|null"),
            (ConsumptionApi.Shown(await ConsumptionApi.ReadAsync(response)), await ConsumptionApi.RowOfAsync(fixture, id)));
    }

    [Fact]
    public async Task Renaming_an_object_to_its_own_name_in_other_letters_succeeds()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"home"}""");

        using HttpResponseMessage response = await ConsumptionApi.UpdateAsync(fixture, bearer, id, """{"name":"HOME"}""");

        Assert.Equal((HttpStatusCode.OK, "HOME|null"), (response.StatusCode, await ConsumptionApi.ListedAsync(fixture, bearer)));
    }

    [Fact]
    public async Task Deleting_an_object_answers_204_and_removes_the_row_and_only_that_one()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid deleted = await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Home"}""");
        await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Cabin","permittedPowerKw":4}""");

        using HttpResponseMessage response = await ConsumptionApi.DeleteAsync(fixture, bearer, deleted);

        Assert.Equal((HttpStatusCode.NoContent, "Cabin|4"), (response.StatusCode, await ConsumptionApi.ListedAsync(fixture, bearer)));
    }

    [Fact]
    public async Task A_deleted_name_can_be_used_again()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Home"}""");
        using HttpResponseMessage deleted = await ConsumptionApi.DeleteAsync(fixture, bearer, id);

        using HttpResponseMessage response = await ConsumptionApi.CreateAsync(fixture, bearer, """{"name":"Home"}""");

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    [Fact]
    public async Task Deleting_an_object_twice_answers_404_the_second_time()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ConsumptionApi.CreatedIdAsync(fixture, bearer, """{"name":"Home"}""");
        using HttpResponseMessage first = await ConsumptionApi.DeleteAsync(fixture, bearer, id);

        using HttpResponseMessage second = await ConsumptionApi.DeleteAsync(fixture, bearer, id);

        await ProblemDetailsAssertions.AssertProblemAsync(second, HttpStatusCode.NotFound, "Consumption.ObjectNotFound", Token);
    }
}
