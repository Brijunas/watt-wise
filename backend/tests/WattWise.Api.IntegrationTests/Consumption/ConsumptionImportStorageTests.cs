using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

public class ConsumptionImportStorageTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static readonly string TwoSeries = ImportApi.Body(
        [
            ImportApi.Series("P+", 15, "2026-01-01T22:00:00Z", "0.125,null,2,1234567.891", "0,3"),
            ImportApi.Series("P-", 60, "2026-01-02T00:00:00Z", "0,0.5"),
        ],
        power: "7.5");

    [Fact]
    public async Task A_first_import_stores_the_exact_utc_readings_of_both_series_as_imported_with_their_quality()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer);

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, id, TwoSeries);

        Assert.Equal(
            (
                "False|5/0/0/0/5||null->7.5",
                "P+ 2026-01-01T22:00Z 15 0.125 imported estimated;P+ 2026-01-01T22:30Z 15 2.000 imported measured;P+ 2026-01-01T22:45Z 15 1234567.891 imported estimated;P- 2026-01-02T00:00Z 60 0.000 imported measured;P- 2026-01-02T01:00Z 60 0.500 imported measured",
                "7.5"),
            (await ImportApi.SummaryAsync(response), await ImportApi.RowsAsync(fixture, id), await ImportApi.PowerAsync(fixture, id)));
    }

    [Fact]
    public async Task The_same_payload_again_changes_nothing_not_even_the_row_versions()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer);
        using HttpResponseMessage first = await ImportApi.ImportAsync(fixture, bearer, id, TwoSeries);
        string rows = await ImportApi.RowsAsync(fixture, id);
        string versions = await ImportApi.VersionsAsync(fixture, id);

        using HttpResponseMessage second = await ImportApi.ImportAsync(fixture, bearer, id, TwoSeries);

        Assert.Equal(
            ("False|0/5/0/0/0||null", rows, versions),
            (await ImportApi.SummaryAsync(second), await ImportApi.RowsAsync(fixture, id), await ImportApi.VersionsAsync(fixture, id)));
    }

    [Fact]
    public async Task A_series_with_a_null_at_0000Z_as_the_October_ESO_export_has_stores_no_reading_at_0000Z()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer);

        using HttpResponseMessage response = await ImportApi.ImportAsync(
            fixture, bearer, id, ImportApi.Body([ImportApi.Series("P+", 60, "2026-10-24T23:00:00Z", "1,null,2.5")]));

        Assert.Equal(
            "P+ 2026-10-24T23:00Z 60 1.000 imported measured;P+ 2026-10-25T01:00Z 60 2.500 imported measured",
            await ImportApi.RowsAsync(fixture, id));
    }

    [Theory]
    [InlineData("2026-03-28T22:00:00Z", 92, "2026-03-29T20:45Z")]
    [InlineData("2026-10-24T21:00:00Z", 100, "2026-10-25T21:45Z")]
    public async Task A_Vilnius_day_of_92_or_100_quarters_is_stored_from_its_first_to_its_last_utc_slot(string start, int count, string lastSlot)
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer);

        using HttpResponseMessage response = await ImportApi.ImportAsync(
            fixture, bearer, id, ImportApi.Body([ImportApi.Series("P+", 15, start, string.Join(",", Enumerable.Repeat("1", count)))]));

        string rows = await ImportApi.RowsAsync(fixture, id);
        string[] all = rows.Split(';');
        Assert.Equal(
            (count, $"P+ {start[..16]}Z 15 1.000 imported measured", $"P+ {lastSlot} 15 1.000 imported measured"),
            (all.Length, all[0], all[^1]));
    }

    [Fact]
    public async Task A_25_hour_day_stored_hourly_has_25_distinct_utc_hours()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer);

        using HttpResponseMessage response = await ImportApi.ImportAsync(
            fixture, bearer, id, ImportApi.Body([ImportApi.Series("P+", 60, "2026-10-24T21:00:00Z", string.Join(",", Enumerable.Repeat("1", 25)))]));

        Assert.Equal(
            "25|2026-10-24T21:00Z|2026-10-25T21:00Z",
            await fixture.ScalarAsync($"""
                SELECT count(DISTINCT start_utc) || '|' || to_char(min(start_utc), 'YYYY-MM-DD"T"HH24:MI"Z"') || '|' || to_char(max(start_utc), 'YYYY-MM-DD"T"HH24:MI"Z"') AS "Value"
                FROM app.readings WHERE object_id = {id}
                """));
    }

    [Fact]
    public async Task Deleting_the_object_removes_its_readings()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer);
        using HttpResponseMessage imported = await ImportApi.ImportAsync(fixture, bearer, id, TwoSeries);

        using HttpResponseMessage deleted = await ConsumptionApi.DeleteAsync(fixture, bearer, id);

        Assert.Equal((System.Net.HttpStatusCode.NoContent, string.Empty), (deleted.StatusCode, await ImportApi.RowsAsync(fixture, id)));
    }
}
