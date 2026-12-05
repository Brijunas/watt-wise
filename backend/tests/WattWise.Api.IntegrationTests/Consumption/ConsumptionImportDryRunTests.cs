using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

public class ConsumptionImportDryRunTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    [Fact]
    public async Task A_dry_run_counts_the_manual_edits_reports_the_power_change_and_writes_nothing()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer, "5");
        using HttpResponseMessage seeded = await ImportApi.ImportAsync(fixture, bearer, id, ImportApi.Hourly("1,2,3"));
        await fixture.ExecuteAsync($"UPDATE app.readings SET source = 'manual' WHERE object_id = {id} AND start_utc = '2026-01-01T01:00:00Z'::timestamptz");
        string rows = await ImportApi.RowsAsync(fixture, id);
        string versions = await ImportApi.VersionsAsync(fixture, id);

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, id, ImportApi.Hourly("1,9,8,4", "overwrite", dryRun: true, power: "7.5"));

        Assert.Equal(
            (
                "True|1/1/2/1/3|P+ 2026-01-01T01:00:00+00:00 60 2.000->9 manual;P+ 2026-01-01T02:00:00+00:00 60 3.000->8 imported|5->7.5",
                rows,
                versions,
                "5"),
            (await ImportApi.SummaryAsync(response), await ImportApi.RowsAsync(fixture, id), await ImportApi.VersionsAsync(fixture, id), await ImportApi.PowerAsync(fixture, id)));
    }

    [Fact]
    public async Task A_dry_run_under_fill_missing_says_what_the_commit_would_write()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer);
        using HttpResponseMessage seeded = await ImportApi.ImportAsync(fixture, bearer, id, ImportApi.Hourly("1,2,3"));

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, id, ImportApi.Hourly("1,9,8,4", "fillMissing", dryRun: true));

        Assert.StartsWith("True|1/1/2/0/1|", await ImportApi.SummaryAsync(response), StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_dry_run_on_an_empty_object_stores_nothing()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer);

        using HttpResponseMessage response = await ImportApi.ImportAsync(fixture, bearer, id, ImportApi.Hourly("1,2,3", dryRun: true, power: "7.5"));

        Assert.Equal(("True|3/0/0/0/3||null->7.5", string.Empty, "null"), (await ImportApi.SummaryAsync(response), await ImportApi.RowsAsync(fixture, id), await ImportApi.PowerAsync(fixture, id)));
    }
}
