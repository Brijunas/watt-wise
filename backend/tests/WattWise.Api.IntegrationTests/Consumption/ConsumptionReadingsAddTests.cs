using System.Net;
using System.Text.Json;

using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

public class ConsumptionReadingsAddTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private async Task<(string Bearer, Guid Id)> ObjectAsync()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        return (bearer, await ImportApi.NewObjectAsync(fixture, bearer));
    }

    /// <summary>The status, the outcome and the reading of an add answer on one line.</summary>
    private static async Task<string> AnswerAsync(HttpResponseMessage response)
    {
        JsonElement body = await ConsumptionApi.ReadAsync(response);
        return $"{(int)response.StatusCode}|{body.GetProperty("outcome").GetString()}|{ReadingsApi.Line(body.GetProperty("reading"))}";
    }

    [Fact]
    public async Task A_reading_with_nothing_in_its_slot_is_a_201_added_stored_as_manual_and_measured_with_no_location()
    {
        (string bearer, Guid id) = await ObjectAsync();

        using HttpResponseMessage response = await ReadingsApi.AddAsync(fixture, bearer, id, ReadingsApi.AddBody("2026-01-01T00:15:00Z", 15, "1.5"));

        Assert.Equal(
            ("201|added|2026-01-01T00:15:00+00:00|15|1.5|manual|measured", false, "P+ 2026-01-01T00:15Z 15 1.500 manual measured"),
            (await AnswerAsync(response), response.Headers.Location is not null, await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task A_reading_in_the_P_minus_energy_type_is_stored_as_P_minus()
    {
        (string bearer, Guid id) = await ObjectAsync();

        using HttpResponseMessage response = await ReadingsApi.AddAsync(fixture, bearer, id, ReadingsApi.AddBody("2026-01-01T01:00:00+00:00", 60, "0", energyType: "P-"));

        Assert.Equal(("201", "P- 2026-01-01T01:00Z 60 0.000 manual measured"), (((int)response.StatusCode).ToString(), await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task Overwrite_on_the_same_slot_is_a_200_replaced_and_the_source_becomes_manual_even_for_an_equal_kWh()
    {
        (string bearer, Guid id) = await ObjectAsync();
        await ReadingsApi.SeedHourlyAsync(fixture, bearer, id, "2026-01-01T00:00:00Z", 2);

        using HttpResponseMessage response = await ReadingsApi.AddAsync(fixture, bearer, id, ReadingsApi.AddBody("2026-01-01T00:00:00Z", 60, "1"));

        Assert.Equal(
            ("200|replaced|2026-01-01T00:00:00+00:00|60|1|manual|measured", "P+ 2026-01-01T00:00Z 60 1.000 manual measured;P+ 2026-01-01T01:00Z 60 1.000 imported measured"),
            (await AnswerAsync(response), await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task Fill_missing_on_the_same_slot_is_a_200_unchanged_with_a_null_reading_and_touches_no_row()
    {
        (string bearer, Guid id) = await ObjectAsync();
        await ReadingsApi.SeedHourlyAsync(fixture, bearer, id, "2026-01-01T00:00:00Z", 1);
        string versions = await ImportApi.VersionsAsync(fixture, id);

        using HttpResponseMessage response = await ReadingsApi.AddAsync(fixture, bearer, id, ReadingsApi.AddBody("2026-01-01T00:00:00Z", 60, "9", "fillMissing"));

        Assert.Equal(
            ("200|unchanged|none", "P+ 2026-01-01T00:00Z 60 1.000 imported measured", versions),
            (await AnswerAsync(response), await ImportApi.RowsAsync(fixture, id), await ImportApi.VersionsAsync(fixture, id)));
    }

    [Fact]
    public async Task Overwrite_of_a_quarter_inside_a_stored_hour_replaces_the_hour_with_the_quarter()
    {
        (string bearer, Guid id) = await ObjectAsync();
        await ReadingsApi.SeedHourlyAsync(fixture, bearer, id, "2026-01-01T00:00:00Z", 2);

        using HttpResponseMessage response = await ReadingsApi.AddAsync(fixture, bearer, id, ReadingsApi.AddBody("2026-01-01T00:30:00Z", 15, "0.25"));

        Assert.Equal(
            ("200|replaced|2026-01-01T00:30:00+00:00|15|0.25|manual|measured", "P+ 2026-01-01T00:30Z 15 0.250 manual measured;P+ 2026-01-01T01:00Z 60 1.000 imported measured"),
            (await AnswerAsync(response), await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task Fill_missing_of_a_quarter_inside_a_stored_hour_is_unchanged()
    {
        (string bearer, Guid id) = await ObjectAsync();
        await ReadingsApi.SeedHourlyAsync(fixture, bearer, id, "2026-01-01T00:00:00Z", 1);

        using HttpResponseMessage response = await ReadingsApi.AddAsync(fixture, bearer, id, ReadingsApi.AddBody("2026-01-01T00:30:00Z", 15, "0.25", "fillMissing"));

        Assert.Equal(
            ("200|unchanged|none", "P+ 2026-01-01T00:00Z 60 1.000 imported measured"),
            (await AnswerAsync(response), await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task Overwrite_of_an_hour_over_stored_quarters_replaces_all_of_them_and_leaves_the_other_energy_type()
    {
        (string bearer, Guid id) = await ObjectAsync();
        using HttpResponseMessage seeded = await ImportApi.ImportAsync(
            fixture,
            bearer,
            id,
            ImportApi.Body([ImportApi.Series("P+", 15, "2026-01-01T00:00:00Z", "1,1,1,1,5"), ImportApi.Series("P-", 15, "2026-01-01T00:00:00Z", "7")]));

        using HttpResponseMessage response = await ReadingsApi.AddAsync(fixture, bearer, id, ReadingsApi.AddBody("2026-01-01T00:00:00Z", 60, "4"));

        Assert.Equal(
            ("200|replaced|2026-01-01T00:00:00+00:00|60|4|manual|measured", "P+ 2026-01-01T00:00Z 60 4.000 manual measured;P+ 2026-01-01T01:00Z 15 5.000 imported measured;P- 2026-01-01T00:00Z 15 7.000 imported measured"),
            (await AnswerAsync(response), await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task Fill_missing_of_an_hour_over_one_stored_quarter_is_unchanged()
    {
        (string bearer, Guid id) = await ObjectAsync();
        using HttpResponseMessage seeded = await ImportApi.ImportAsync(
            fixture, bearer, id, ImportApi.Body([ImportApi.Series("P+", 15, "2026-01-01T00:45:00Z", "3")]));

        using HttpResponseMessage response = await ReadingsApi.AddAsync(fixture, bearer, id, ReadingsApi.AddBody("2026-01-01T00:00:00Z", 60, "4", "fillMissing"));

        Assert.Equal(("200|unchanged|none", "P+ 2026-01-01T00:45Z 15 3.000 imported measured"), (await AnswerAsync(response), await ImportApi.RowsAsync(fixture, id)));
    }

    [Theory]
    [InlineData("2026-01-01T00:15:00Z", 60, "1", "startUtc")]
    [InlineData("2026-01-01T00:07:00Z", 15, "1", "startUtc")]
    [InlineData("9000-12-31T22:00:00Z", 15, "1", "startUtc")]
    [InlineData("2026-01-01T00:00:00Z", 30, "1", "resolutionMinutes")]
    [InlineData("2026-01-01T00:00:00Z", 15, "-0.5", "kwh")]
    [InlineData("2026-01-01T00:00:00Z", 15, "1.2345", "kwh")]
    [InlineData("2026-01-01T00:00:00Z", 15, "1000000000", "kwh")]
    public async Task A_valid_json_body_that_breaks_a_rule_is_a_400_Validation_Failed_naming_the_field_and_stores_nothing(string start, int resolution, string kwh, string expectedKey)
    {
        (string bearer, Guid id) = await ObjectAsync();

        using HttpResponseMessage response = await ReadingsApi.AddAsync(fixture, bearer, id, ReadingsApi.AddBody(start, resolution, kwh));

        Assert.Equal((expectedKey, ""), (await ReadingsApi.ErrorKeysAsync(response, Token), await ImportApi.RowsAsync(fixture, id)));
    }

    [Theory]
    [InlineData("2026-01-01T00:00:00Z", 15, "1.250", "P+ 2026-01-01T00:00Z 15 1.250 manual measured")]
    [InlineData("0001-01-01T00:00:00Z", 60, "999999999.999", "P+ 0001-01-01T00:00Z 60 999999999.999 manual measured")]
    [InlineData("9000-12-31T21:00:00Z", 60, "0", "P+ 9000-12-31T21:00Z 60 0.000 manual measured")]
    public async Task A_reading_at_the_edges_of_the_accepted_values_is_stored(string start, int resolution, string kwh, string expectedRow)
    {
        (string bearer, Guid id) = await ObjectAsync();

        using HttpResponseMessage response = await ReadingsApi.AddAsync(fixture, bearer, id, ReadingsApi.AddBody(start, resolution, kwh));

        Assert.Equal((HttpStatusCode.Created, expectedRow), (response.StatusCode, await ImportApi.RowsAsync(fixture, id)));
    }

    [Theory]
    [InlineData("\"kwh\":1.5", "\"kwh\":\"1.5\"")]
    public async Task A_body_the_strict_settings_refuse_is_a_400_General_BadRequest_with_a_fixed_detail_and_stores_nothing(string find, string replace)
    {
        (string bearer, Guid id) = await ObjectAsync();
        string valid = ReadingsApi.AddBody("2026-01-01T00:00:00Z", 15, "1.5");
        Assert.Contains(find, valid, StringComparison.Ordinal);

        using HttpResponseMessage response = await ReadingsApi.AddAsync(fixture, bearer, id, valid.Replace(find, replace, StringComparison.Ordinal));

        JsonElement problem = await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "General.BadRequest", Token);
        Assert.Equal(("The body is not a valid reading.", ""), (problem.GetProperty("detail").GetString(), await ImportApi.RowsAsync(fixture, id)));
    }

    [Theory]
    [InlineData("null")]
    [InlineData("")]
    [InlineData("[]")]
    public async Task A_body_that_is_not_a_reading_object_is_a_400_General_BadRequest(string body)
    {
        (string bearer, Guid id) = await ObjectAsync();

        using HttpResponseMessage response = await ReadingsApi.AddAsync(fixture, bearer, id, body);

        await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.BadRequest, "General.BadRequest", Token);
    }

    [Fact]
    public async Task A_body_that_is_not_json_is_a_415_and_stores_nothing()
    {
        (string bearer, Guid id) = await ObjectAsync();

        using HttpResponseMessage response = await ReadingsApi.AddAsync(fixture, bearer, id, "x", "text/plain");

        Assert.Equal((HttpStatusCode.UnsupportedMediaType, ""), (response.StatusCode, await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task An_unknown_object_with_an_invalid_body_is_a_validation_error_and_with_a_valid_one_a_404()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);

        using HttpResponseMessage invalid = await ReadingsApi.AddAsync(fixture, bearer, Guid.NewGuid(), ReadingsApi.AddBody("2026-01-01T00:00:00Z", 15, "-1"));
        using HttpResponseMessage valid = await ReadingsApi.AddAsync(fixture, bearer, Guid.NewGuid(), ReadingsApi.AddBody("2026-01-01T00:00:00Z", 15, "1"));

        Assert.Equal((HttpStatusCode.BadRequest, HttpStatusCode.NotFound), (invalid.StatusCode, valid.StatusCode));
    }
}
