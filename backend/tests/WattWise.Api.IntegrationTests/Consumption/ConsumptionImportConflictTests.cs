using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

public class ConsumptionImportConflictTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    /// <summary>An object with hourly P+ readings 1, 2, 3 (00:00 to 02:00Z) and a P- reading, imported through the endpoint.</summary>
    private async Task<(string Bearer, Guid Id)> SeededAsync(string? power = null)
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer, power);
        using HttpResponseMessage seeded = await ImportApi.ImportAsync(
            fixture, bearer, id, ImportApi.Body([ImportApi.Series("P+", 60, "2026-01-01T00:00:00Z", "1,2,3"), ImportApi.Series("P-", 60, "2026-01-01T00:00:00Z", "9")]));
        return (bearer, id);
    }

    [Fact]
    public async Task Overwrite_replaces_the_differing_reading_adds_the_new_one_and_leaves_the_others_untouched()
    {
        (string bearer, Guid id) = await SeededAsync();
        string[] before = (await ImportApi.VersionsAsync(fixture, id)).Split(',');

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, id, ImportApi.Hourly("1,5,3,4", "overwrite"));

        string[] after = (await ImportApi.VersionsAsync(fixture, id)).Split(',');
        Assert.Equal(
            (
                "False|1/2/1/0/2|P+ 2026-01-01T01:00:00+00:00 60 2.000->5 imported|null",
                "P+ 2026-01-01T00:00Z 60 1.000 imported measured;P+ 2026-01-01T01:00Z 60 5.000 imported measured;P+ 2026-01-01T02:00Z 60 3.000 imported measured;P+ 2026-01-01T03:00Z 60 4.000 imported measured;P- 2026-01-01T00:00Z 60 9.000 imported measured",
                "same|changed|same|same"),
            (
                await ImportApi.SummaryAsync(response),
                await ImportApi.RowsAsync(fixture, id),
                string.Join("|", [Same(before[0], after[0]), Same(before[1], after[1]), Same(before[2], after[2]), Same(before[3], after[4])])));
    }

    [Fact]
    public async Task Fill_missing_keeps_the_differing_reading_and_writes_only_the_new_one()
    {
        (string bearer, Guid id) = await SeededAsync();
        string[] before = (await ImportApi.VersionsAsync(fixture, id)).Split(',');

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, id, ImportApi.Hourly("1,5,3,4", "fillMissing"));

        // The new 03:00 row sits before the P- row, so the old P- row is index 4 afterwards.
        string[] after = (await ImportApi.VersionsAsync(fixture, id)).Split(',');
        Assert.Equal(
            (
                "False|1/2/1/0/1|P+ 2026-01-01T01:00:00+00:00 60 2.000->5 imported|null",
                "P+ 2026-01-01T00:00Z 60 1.000 imported measured;P+ 2026-01-01T01:00Z 60 2.000 imported measured;P+ 2026-01-01T02:00Z 60 3.000 imported measured;P+ 2026-01-01T03:00Z 60 4.000 imported measured;P- 2026-01-01T00:00Z 60 9.000 imported measured",
                "same|same|same|same"),
            (
                await ImportApi.SummaryAsync(response),
                await ImportApi.RowsAsync(fixture, id),
                string.Join("|", [Same(before[0], after[0]), Same(before[1], after[1]), Same(before[2], after[2]), Same(before[3], after[4])])));
    }

    [Fact]
    public async Task Overwrite_gives_a_manual_reading_the_source_imported_and_the_files_quality()
    {
        (string bearer, Guid id) = await SeededAsync();
        await fixture.ExecuteAsync($"UPDATE app.readings SET source = 'manual' WHERE object_id = {id} AND energy_type = 'P+' AND start_utc = '2026-01-01T01:00:00Z'::timestamptz");

        using HttpResponseMessage response = await ImportApi.ImportAsync(
            fixture, bearer, id, ImportApi.Body([ImportApi.Series("P+", 60, "2026-01-01T01:00:00Z", "7", "0")]));

        Assert.Equal(
            ("False|0/0/1/1/1|P+ 2026-01-01T01:00:00+00:00 60 2.000->7 manual|null", "P+ 2026-01-01T01:00Z 60 7.000 imported estimated"),
            (await ImportApi.SummaryAsync(response), (await ImportApi.RowsAsync(fixture, id)).Split(';')[1]));
    }

    [Fact]
    public async Task Quarters_that_sum_to_a_stored_hour_replace_it_under_fill_missing_and_are_counted_identical()
    {
        (string bearer, Guid id) = await SeededAsync();

        using HttpResponseMessage response = await ImportApi.ImportAsync(
            fixture, bearer, id, ImportApi.Body([ImportApi.Series("P+", 15, "2026-01-01T00:00:00Z", "0.25,0.25,0.25,0.25")], "fillMissing"));

        Assert.Equal(
            (
                "False|0/4/0/0/4||null",
                "P+ 2026-01-01T00:00Z 15 0.250 imported measured;P+ 2026-01-01T00:15Z 15 0.250 imported measured;P+ 2026-01-01T00:30Z 15 0.250 imported measured;P+ 2026-01-01T00:45Z 15 0.250 imported measured;P+ 2026-01-01T01:00Z 60 2.000 imported measured;P+ 2026-01-01T02:00Z 60 3.000 imported measured;P- 2026-01-01T00:00Z 60 9.000 imported measured"),
            (await ImportApi.SummaryAsync(response), await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task An_hour_over_stored_quarters_that_differ_replaces_them_under_overwrite()
    {
        (string bearer, Guid id) = await SeededAsync();
        using HttpResponseMessage quarters = await ImportApi.ImportAsync(
            fixture, bearer, id, ImportApi.Body([ImportApi.Series("P+", 15, "2026-01-01T05:00:00Z", "0.25,0.25")]));

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, id, ImportApi.Body([ImportApi.Series("P+", 60, "2026-01-01T05:00:00Z", "4")]));

        Assert.Equal(
            ("False|0/0/1/0/1|P+ 2026-01-01T05:00:00+00:00 60 0.500->4 imported|null", "P+ 2026-01-01T05:00Z 60 4.000 imported measured"),
            (await ImportApi.SummaryAsync(response), (await ImportApi.RowsAsync(fixture, id)).Split(';')[3]));
    }

    [Fact]
    public async Task A_new_power_in_the_file_is_set_under_either_policy_and_the_readings_follow_the_policy()
    {
        (string bearer, Guid id) = await SeededAsync("5");

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, id, ImportApi.Hourly("1,5,3", "fillMissing", power: "7.5"));

        Assert.Equal(("False|0/2/1/0/0|P+ 2026-01-01T01:00:00+00:00 60 2.000->5 imported|5->7.5", "7.5"), (await ImportApi.SummaryAsync(response), await ImportApi.PowerAsync(fixture, id)));
    }

    [Fact]
    public async Task A_file_without_a_power_leaves_the_stored_power_alone()
    {
        (string bearer, Guid id) = await SeededAsync("5");

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, id, ImportApi.Hourly("1,2,3"));

        Assert.Equal(("False|0/3/0/0/0||null", "5"), (await ImportApi.SummaryAsync(response), await ImportApi.PowerAsync(fixture, id)));
    }

    private static string Same(string before, string after) => before == after ? "same" : "changed";
}
