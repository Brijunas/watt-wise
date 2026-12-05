using System.Net;
using System.Text.Json;

using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

/// <summary>
/// Each refused body leaves the object as it was. Which strict setting refuses each body is pinned in <c>ReadingJsonOptionsTests</c> (Api.Tests);
/// here the endpoint's answer is checked: 400 and its code, and that nothing was stored.
/// </summary>
public class ConsumptionImportRejectionTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    private const string Valid =
        """{"series":[{"energyType":"P+","resolutionMinutes":15,"startUtc":"2026-01-01T00:00:00Z","values":[1.5,null],"estimated":[0]}],"conflictPolicy":"overwrite","dryRun":false,"permittedPowerKw":7.5}""";

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private async Task<(string Bearer, Guid Id)> ObjectAsync()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        return (bearer, await ImportApi.NewObjectAsync(fixture, bearer, "5"));
    }

    private async Task<string> StoredStateAsync(Guid id) => $"{await ImportApi.RowsAsync(fixture, id)}|{await ImportApi.PowerAsync(fixture, id)}";

    [Theory]
    [InlineData("\"dryRun\":false", "\"dryRun\":false,\"dryRun\":true")]
    [InlineData("\"resolutionMinutes\":15", "\"resolutionMinutes\":\"15\"")]
    [InlineData("[1.5,null]", "[\"1.5\",null]")]
    [InlineData("\"permittedPowerKw\":7.5", "\"permittedPowerKw\":\"7.5\"")]
    [InlineData("\"dryRun\":false", "\"dryRun\":false,\"address\":\"Gatve 1\"")]
    [InlineData("\"series\"", "\"Series\"")]
    [InlineData("\"dryRun\"", "\"DryRun\"")]
    [InlineData("\"P+\"", "\"p+\"")]
    [InlineData("\"overwrite\"", "\"Overwrite\"")]
    [InlineData("\"overwrite\"", "0")]
    [InlineData("[1.5,null]", "[NaN,null]")]
    [InlineData("[1.5,null]", "[1e400,null]")]
    [InlineData("\"2026-01-01T00:00:00Z\"", "\"2026-01-01T02:00:00+02:00\"")]
    [InlineData("\"series\":[{", "\"series\":[null,{")]
    public async Task A_body_the_strict_settings_refuse_is_a_400_General_BadRequest_with_a_fixed_detail_and_stores_nothing(string find, string replace)
    {
        (string bearer, Guid id) = await ObjectAsync();
        Assert.Contains(find, Valid, StringComparison.Ordinal);

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, id, Valid.Replace(find, replace));

        JsonElement problem = await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "General.BadRequest", Token);
        Assert.Equal(("The body is not a valid import.", "|5"), (problem.GetProperty("detail").GetString(), await StoredStateAsync(id)));
    }

    [Fact]
    public async Task A_series_list_holding_only_null_is_a_400_General_BadRequest_with_the_fixed_detail_and_stores_nothing()
    {
        (string bearer, Guid id) = await ObjectAsync();

        using HttpResponseMessage response = await ImportApi.ImportAsync(
            fixture, bearer, id, """{"series":[null],"conflictPolicy":"overwrite","dryRun":false,"permittedPowerKw":7.5}""");

        JsonElement problem = await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "General.BadRequest", Token);
        Assert.Equal(("The body is not a valid import.", "|5"), (problem.GetProperty("detail").GetString(), await StoredStateAsync(id)));
    }

    [Theory]
    [InlineData("")]
    [InlineData("null")]
    [InlineData("[]")]
    [InlineData("{")]
    public async Task A_body_that_is_not_an_import_object_is_a_400_General_BadRequest(string body)
    {
        (string bearer, Guid id) = await ObjectAsync();

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, id, body);

        await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "General.BadRequest", Token);
    }

    [Fact]
    public async Task More_values_than_the_most_a_series_can_hold_is_a_400_General_BadRequest_and_stores_nothing()
    {
        (string bearer, Guid id) = await ObjectAsync();
        string body = ImportApi.Body([ImportApi.Series("P+", 15, "2026-01-01T00:00:00Z", string.Join(",", Enumerable.Repeat("1", (1131 * 96) + 1)))]);

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, id, body);

        await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "General.BadRequest", Token);
        Assert.Equal("|5", await StoredStateAsync(id));
    }

    public static TheoryData<string, string> InvalidFields => new()
    {
        { Valid.Replace("00:00:00Z", "00:10:00Z"), "series[0].startUtc" },
        { Valid.Replace("[1.5,null]", "[-1.5,null]"), "series[0].values" },
        { Valid.Replace("[1.5,null]", "[1.5,0.0001]"), "series[0].values" },
        { Valid.Replace("[1.5,null]", "[1000000000]"), "series[0].values" },
        { Valid.Replace("[1.5,null]", "[null,null]"), "series[0].values,series[0].estimated" },
        { Valid.Replace("[1.5,null]", "[]").Replace("[0]", "[]"), "series[0].values" },
        { Valid.Replace("[1.5,null]", "[null,null]").Replace("[0]", "[]"), "series[0].values" },
        { Valid.Replace("[0]", "[1]"), "series[0].estimated" },
        { Valid.Replace("\"resolutionMinutes\":15", "\"resolutionMinutes\":30"), "series[0].resolutionMinutes" },
        { """{"series":[],"conflictPolicy":"overwrite","dryRun":false}""", "series" },
        { Valid.Replace("\"permittedPowerKw\":7.5", "\"permittedPowerKw\":0"), "permittedPowerKw" },
        { ImportApi.Hourly(string.Join(",", Enumerable.Repeat("1", 27049))), "series[0].values" },
    };

    [Theory]
    [MemberData(nameof(InvalidFields))]
    public async Task A_valid_json_body_that_breaks_a_rule_is_a_400_Validation_Failed_naming_the_field_and_stores_nothing(string body, string expectedKey)
    {
        (string bearer, Guid id) = await ObjectAsync();

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, id, body);

        JsonElement problem = await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "Validation.Failed", Token);
        Assert.Equal(
            (expectedKey, "|5"),
            (string.Join(",", problem.GetProperty("errors").EnumerateObject().Select(property => property.Name)), await StoredStateAsync(id)));
    }

    [Fact]
    public async Task Two_series_of_one_energy_type_are_a_400_for_series()
    {
        (string bearer, Guid id) = await ObjectAsync();
        string body = ImportApi.Body([ImportApi.Series("P+", 60, "2026-01-01T00:00:00Z", "1"), ImportApi.Series("P+", 60, "2026-01-02T00:00:00Z", "1")]);

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, id, body);

        JsonElement problem = await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "Validation.Failed", Token);
        Assert.Equal(("series", "|5"), (string.Join(",", problem.GetProperty("errors").EnumerateObject().Select(property => property.Name)), await StoredStateAsync(id)));
    }

    [Fact]
    public async Task Hourly_values_spanning_exactly_37_months_are_accepted()
    {
        (string bearer, Guid id) = await ObjectAsync();

        using HttpResponseMessage response = await ImportApi.ImportAsync(
            fixture, bearer, id, ImportApi.Hourly(string.Join(",", Enumerable.Repeat("1", 27048))));

        Assert.Equal(
            "True|27048",
            $"{response.StatusCode == HttpStatusCode.OK}|{await fixture.ScalarAsync($"""SELECT count(*)::text AS "Value" FROM app.readings WHERE object_id = {id}""")}");
    }

    [Theory]
    [InlineData("text/plain")]
    [InlineData("application/x-www-form-urlencoded")]
    public async Task A_body_that_is_not_sent_as_json_is_a_415_and_stores_nothing(string contentType)
    {
        (string bearer, Guid id) = await ObjectAsync();

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, id, Valid, contentType);

        Assert.Equal((HttpStatusCode.UnsupportedMediaType, "|5"), (response.StatusCode, await StoredStateAsync(id)));
    }

    [Fact]
    public async Task A_json_content_type_with_a_charset_is_accepted()
    {
        (string bearer, Guid id) = await ObjectAsync();

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, id, Valid, "application/json; charset=utf-8");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
