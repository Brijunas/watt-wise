using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

public class ConsumptionReadingsListTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private async Task<(string Bearer, Guid Id)> ObjectAsync()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        return (bearer, await ImportApi.NewObjectAsync(fixture, bearer));
    }

    [Fact]
    public async Task A_range_lists_its_readings_oldest_first_with_the_total_and_the_all_time_extent_of_that_energy_type_only()
    {
        (string bearer, Guid id) = await ObjectAsync();
        // Vilnius is UTC+2: 2026-01-02 is [2026-01-01T22:00Z, 2026-01-02T22:00Z).
        using HttpResponseMessage first = await ImportApi.ImportAsync(
            fixture, bearer, id, ImportApi.Body([ImportApi.Series("P+", 60, "2026-01-01T20:00:00Z", "1,2,3,4.5", "2"), ImportApi.Series("P-", 60, "2025-05-05T00:00:00Z", "9")]));
        using HttpResponseMessage later = await ImportApi.ImportAsync(fixture, bearer, id, ImportApi.Body([ImportApi.Series("P+", 60, "2030-05-05T00:00:00Z", "7")]));

        using HttpResponseMessage response = await ReadingsApi.ListAsync(fixture, bearer, id, ReadingsApi.RangeQuery("2026-01-02", "2026-01-02"));

        // The 20:00Z and 21:00Z hours are before the day; 22:00Z (value 3, estimated) and 23:00Z (4.5) are in it; the P- reading is ignored.
        Assert.Equal(
            "2|2026-01-01T22:00:00+00:00|60|3|imported|estimated|2026-01-01T23:00:00+00:00|60|4.5|imported|measured|null|2|2026-01-01T20:00:00+00:00|2030-05-05T00:00:00+00:00",
            await ReadingsApi.PageAsync(response));
    }

    [Fact]
    public async Task The_other_energy_type_lists_only_its_own_readings()
    {
        (string bearer, Guid id) = await ObjectAsync();
        using HttpResponseMessage seeded = await ImportApi.ImportAsync(
            fixture, bearer, id, ImportApi.Body([ImportApi.Series("P+", 60, "2026-01-01T22:00:00Z", "1"), ImportApi.Series("P-", 60, "2026-01-01T22:00:00Z", "9,8")]));

        using HttpResponseMessage response = await ReadingsApi.ListAsync(fixture, bearer, id, ReadingsApi.RangeQuery("2026-01-02", "2026-01-02", "P-"));

        Assert.Equal(
            "2|2026-01-01T22:00:00+00:00|60|9|imported|measured|2026-01-01T23:00:00+00:00|60|8|imported|measured|null|2|2026-01-01T22:00:00+00:00|2026-01-01T23:00:00+00:00",
            await ReadingsApi.PageAsync(response));
    }

    [Fact]
    public async Task An_object_with_no_readings_lists_an_empty_page_with_null_extent()
    {
        (string bearer, Guid id) = await ObjectAsync();

        using HttpResponseMessage response = await ReadingsApi.ListAsync(fixture, bearer, id, ReadingsApi.RangeQuery("2026-01-02", "2026-01-02"));

        Assert.Equal("0|-|-|null|0|null|null", await ReadingsApi.PageAsync(response));
    }

    [Fact]
    public async Task A_range_of_1001_readings_pages_at_1000_with_a_cursor_and_the_second_page_has_the_last_one()
    {
        (string bearer, Guid id) = await ObjectAsync();
        await ReadingsApi.SeedHourlyAsync(fixture, bearer, id, "2025-12-31T22:00:00Z", 1001);
        string query = ReadingsApi.RangeQuery("2026-01-01", "2026-02-28");

        using HttpResponseMessage first = await ReadingsApi.ListAsync(fixture, bearer, id, query);
        // 999 hours after 2025-12-31T22:00Z is 2026-02-11T13:00Z; the 1001st reading starts at 14:00Z.
        string firstPage = await ReadingsApi.PageAsync(first);
        using HttpResponseMessage second = await ReadingsApi.ListAsync(fixture, bearer, id, query + "&cursor=2026-02-11T13:00:00Z");

        Assert.Equal(
            (
                "1000|2025-12-31T22:00:00+00:00|60|1|imported|measured|2026-02-11T13:00:00+00:00|60|1|imported|measured|2026-02-11T13:00:00Z|1001|2025-12-31T22:00:00+00:00|2026-02-11T14:00:00+00:00",
                "1|2026-02-11T14:00:00+00:00|60|1|imported|measured|2026-02-11T14:00:00+00:00|60|1|imported|measured|null|1001|2025-12-31T22:00:00+00:00|2026-02-11T14:00:00+00:00"),
            (firstPage, await ReadingsApi.PageAsync(second)));
    }

    [Fact]
    public async Task The_23_hour_day_2026_03_29_lists_23_hourly_readings_and_not_its_neighbours()
    {
        (string bearer, Guid id) = await ObjectAsync();
        // 21:00Z the evening before, 23 hours from 22:00Z (the day), 21:00Z the next evening.
        await ReadingsApi.SeedHourlyAsync(fixture, bearer, id, "2026-03-28T21:00:00Z", 25);

        using HttpResponseMessage response = await ReadingsApi.ListAsync(fixture, bearer, id, ReadingsApi.RangeQuery("2026-03-29", "2026-03-29"));

        Assert.Equal(
            "23|2026-03-28T22:00:00+00:00|60|1|imported|measured|2026-03-29T20:00:00+00:00|60|1|imported|measured|null|23|2026-03-28T21:00:00+00:00|2026-03-29T21:00:00+00:00",
            await ReadingsApi.PageAsync(response));
    }

    [Fact]
    public async Task The_25_hour_day_2026_10_25_lists_25_hourly_readings_and_not_its_neighbours()
    {
        (string bearer, Guid id) = await ObjectAsync();
        await ReadingsApi.SeedHourlyAsync(fixture, bearer, id, "2026-10-24T20:00:00Z", 27);

        using HttpResponseMessage response = await ReadingsApi.ListAsync(fixture, bearer, id, ReadingsApi.RangeQuery("2026-10-25", "2026-10-25"));

        Assert.Equal(
            "25|2026-10-24T21:00:00+00:00|60|1|imported|measured|2026-10-25T21:00:00+00:00|60|1|imported|measured|null|25|2026-10-24T20:00:00+00:00|2026-10-25T22:00:00+00:00",
            await ReadingsApi.PageAsync(response));
    }

    [Theory]
    [InlineData("energyType=P%2B&from=0001-01-01&to=0001-01-02")]
    [InlineData("energyType=P%2B&from=9000-12-31&to=9000-12-31")]
    [InlineData("energyType=P%2B&from=2026-01-01&to=2029-01-31")]
    public async Task A_range_at_the_edge_of_the_years_or_of_37_months_is_a_200_with_no_readings(string query)
    {
        (string bearer, Guid id) = await ObjectAsync();

        using HttpResponseMessage response = await ReadingsApi.ListAsync(fixture, bearer, id, query);

        Assert.Equal("0|-|-|null|0|null|null", await ReadingsApi.PageAsync(response));
    }

    [Theory]
    [InlineData("from=2026-01-01&to=2026-01-02", "energyType")]
    [InlineData("energyType=P+&from=2026-01-01&to=2026-01-02", "energyType")]
    [InlineData("energyType=P%2B&to=2026-01-02", "from")]
    [InlineData("energyType=P%2B&from=2026-13-01&to=2026-01-02", "from")]
    [InlineData("energyType=P%2B&from=2026-01-01&to=2026-01-02&cursor=garbage", "cursor")]
    [InlineData("energyType=P%2B&from=2026-01-01&to=2026-01-02&cursor=2026-01-02T22:00:00Z", "cursor")]
    [InlineData("energyType=P%2B&from=2026-01-01&to=2026-01-02&cursor=2026-01-01T22:00:00+00:00", "cursor")]
    public async Task A_bad_query_is_a_400_Validation_Failed_naming_the_field(string query, string expectedKey)
    {
        (string bearer, Guid id) = await ObjectAsync();

        using HttpResponseMessage response = await ReadingsApi.ListAsync(fixture, bearer, id, query);

        Assert.Equal(expectedKey, await ReadingsApi.ErrorKeysAsync(response, Token));
    }
}
