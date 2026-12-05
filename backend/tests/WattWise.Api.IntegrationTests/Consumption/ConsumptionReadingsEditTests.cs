using System.Net;
using System.Text.Json;

using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

public class ConsumptionReadingsEditTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private async Task<(string Bearer, Guid Id)> SeededAsync()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer);
        using HttpResponseMessage seeded = await ImportApi.ImportAsync(
            fixture, bearer, id, ImportApi.Body([ImportApi.Series("P+", 60, "2026-01-01T00:00:00Z", "1,2", "0"), ImportApi.Series("P-", 60, "2026-01-01T00:00:00Z", "9")]));
        return (bearer, id);
    }

    private const string Untouched = "P+ 2026-01-01T00:00Z 60 1.000 imported estimated;P+ 2026-01-01T01:00Z 60 2.000 imported measured;P- 2026-01-01T00:00Z 60 9.000 imported measured";

    [Fact]
    public async Task Editing_sets_the_kWh_and_makes_an_estimated_imported_reading_manual_and_measured_keeping_its_resolution()
    {
        (string bearer, Guid id) = await SeededAsync();

        using HttpResponseMessage response = await ReadingsApi.EditAsync(fixture, bearer, id, ReadingsApi.EditBody("2026-01-01T00:00:00Z", "4.125"));

        Assert.Equal(
            (
                HttpStatusCode.OK,
                "2026-01-01T00:00:00+00:00|60|4.125|manual|measured",
                "P+ 2026-01-01T00:00Z 60 4.125 manual measured;P+ 2026-01-01T01:00Z 60 2.000 imported measured;P- 2026-01-01T00:00Z 60 9.000 imported measured"),
            (response.StatusCode, ReadingsApi.Line(await ConsumptionApi.ReadAsync(response)), await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task Editing_the_P_minus_reading_at_a_start_both_types_share_changes_only_that_one()
    {
        (string bearer, Guid id) = await SeededAsync();

        using HttpResponseMessage response = await ReadingsApi.EditAsync(fixture, bearer, id, ReadingsApi.EditBody("2026-01-01T00:00:00+00:00", "0", "P-"));

        Assert.Equal(
            "P+ 2026-01-01T00:00Z 60 1.000 imported estimated;P+ 2026-01-01T01:00Z 60 2.000 imported measured;P- 2026-01-01T00:00Z 60 0.000 manual measured",
            await ImportApi.RowsAsync(fixture, id));
    }

    [Theory]
    [InlineData("2026-01-01T00:15:00Z")]
    [InlineData("2026-01-01T00:00:00.005Z")]
    [InlineData("2026-01-01T00:00:00.0000001Z")]
    [InlineData("2027-01-01T00:00:00Z")]
    public async Task A_start_with_no_reading_is_a_404_Consumption_ReadingNotFound_and_changes_nothing(string start)
    {
        (string bearer, Guid id) = await SeededAsync();

        using HttpResponseMessage response = await ReadingsApi.EditAsync(fixture, bearer, id, ReadingsApi.EditBody(start, "5"));

        await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.NotFound, "Consumption.ReadingNotFound", Token);
        Assert.Equal(Untouched, await ImportApi.RowsAsync(fixture, id));
    }

    [Theory]
    [InlineData("2026-01-01T00:00:00Z", "-1", "kwh")]
    [InlineData("2026-01-01T00:00:00Z", "1.0001", "kwh")]
    [InlineData("2026-01-01T00:00:00Z", "1000000000", "kwh")]
    [InlineData("9000-12-31T22:00:00Z", "1", "startUtc")]
    public async Task A_valid_json_body_that_breaks_a_rule_is_a_400_Validation_Failed_naming_the_field_and_changes_nothing(string start, string kwh, string expectedKey)
    {
        (string bearer, Guid id) = await SeededAsync();

        using HttpResponseMessage response = await ReadingsApi.EditAsync(fixture, bearer, id, ReadingsApi.EditBody(start, kwh));

        Assert.Equal((expectedKey, Untouched), (await ReadingsApi.ErrorKeysAsync(response, Token), await ImportApi.RowsAsync(fixture, id)));
    }

    [Theory]
    [InlineData("\"kwh\":2.5", "\"kwh\":\"2.5\"")]
    public async Task A_body_the_strict_settings_refuse_is_a_400_General_BadRequest_with_a_fixed_detail_and_changes_nothing(string find, string replace)
    {
        (string bearer, Guid id) = await SeededAsync();
        string valid = ReadingsApi.EditBody("2026-01-01T00:00:00Z", "2.5");
        Assert.Contains(find, valid, StringComparison.Ordinal);

        using HttpResponseMessage response = await ReadingsApi.EditAsync(fixture, bearer, id, valid.Replace(find, replace, StringComparison.Ordinal));

        JsonElement problem = await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "General.BadRequest", Token);
        Assert.Equal(("The body is not a valid reading.", Untouched), (problem.GetProperty("detail").GetString(), await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task Editing_a_stored_quarter_keeps_its_resolution_of_15()
    {
        (string bearer, Guid id) = await SeededAsync();
        using HttpResponseMessage quarters = await ImportApi.ImportAsync(
            fixture, bearer, id, ImportApi.Body([ImportApi.Series("P+", 15, "2026-02-01T00:00:00Z", "1,2")]));

        using HttpResponseMessage response = await ReadingsApi.EditAsync(fixture, bearer, id, ReadingsApi.EditBody("2026-02-01T00:15:00Z", "7"));

        Assert.Equal(
            (
                "2026-02-01T00:15:00+00:00|15|7|manual|measured",
                "P+ 2026-01-01T00:00Z 60 1.000 imported estimated;P+ 2026-01-01T01:00Z 60 2.000 imported measured;P+ 2026-02-01T00:00Z 15 1.000 imported measured;P+ 2026-02-01T00:15Z 15 7.000 manual measured;P- 2026-01-01T00:00Z 60 9.000 imported measured"),
            (ReadingsApi.Line(await ConsumptionApi.ReadAsync(response)), await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task A_null_body_is_a_400_General_BadRequest_with_the_fixed_detail_and_changes_nothing()
    {
        (string bearer, Guid id) = await SeededAsync();

        using HttpResponseMessage response = await ReadingsApi.EditAsync(fixture, bearer, id, "null");

        JsonElement problem = await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "General.BadRequest", Token);
        Assert.Equal(("The body is not a valid reading.", Untouched), (problem.GetProperty("detail").GetString(), await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task A_body_that_is_not_json_is_a_415_and_changes_nothing()
    {
        (string bearer, Guid id) = await SeededAsync();

        using HttpResponseMessage response = await ReadingsApi.EditAsync(fixture, bearer, id, "x", "text/plain");

        Assert.Equal((HttpStatusCode.UnsupportedMediaType, Untouched), (response.StatusCode, await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task An_unknown_object_is_a_404_Consumption_ObjectNotFound_even_for_a_start_with_no_reading()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);

        using HttpResponseMessage response = await ReadingsApi.EditAsync(fixture, bearer, Guid.NewGuid(), ReadingsApi.EditBody("2026-01-01T00:00:00.005Z", "1"));

        await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.NotFound, "Consumption.ObjectNotFound", Token);
    }
}
