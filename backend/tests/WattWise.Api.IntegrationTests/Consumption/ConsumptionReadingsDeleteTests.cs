using System.Net;
using System.Text.Json;

using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

public class ConsumptionReadingsDeleteTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private async Task<(string Bearer, Guid Id)> SeededAsync()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer);
        using HttpResponseMessage seeded = await ImportApi.ImportAsync(
            fixture, bearer, id, ImportApi.Body([ImportApi.Series("P+", 60, "2026-01-01T00:00:00Z", "1,2,3"), ImportApi.Series("P-", 60, "2026-01-01T01:00:00Z", "9")]));
        return (bearer, id);
    }

    private const string Both = "P+ 2026-01-01T00:00Z 60 1.000 imported measured;P+ 2026-01-01T01:00Z 60 2.000 imported measured;P+ 2026-01-01T02:00Z 60 3.000 imported measured;P- 2026-01-01T01:00Z 60 9.000 imported measured";

    private const string WithoutHour1 = "P+ 2026-01-01T00:00Z 60 1.000 imported measured;P+ 2026-01-01T02:00Z 60 3.000 imported measured;P- 2026-01-01T01:00Z 60 9.000 imported measured";

    [Theory]
    [InlineData("energyType=P%2B&startUtc=2026-01-01T01:00:00Z")]
    [InlineData("energyType=P%2B&startUtc=2026-01-01T01:00:00%2B00:00")]
    public async Task Deleting_by_start_is_a_204_and_removes_only_that_energy_types_reading_whether_the_start_ends_in_Z_or_an_encoded_offset(string query)
    {
        (string bearer, Guid id) = await SeededAsync();

        using HttpResponseMessage response = await ReadingsApi.DeleteAsync(fixture, bearer, id, query);

        Assert.Equal((HttpStatusCode.NoContent, WithoutHour1), (response.StatusCode, await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task Deleting_the_P_minus_reading_leaves_the_P_plus_reading_at_the_same_start()
    {
        (string bearer, Guid id) = await SeededAsync();

        using HttpResponseMessage response = await ReadingsApi.DeleteAsync(fixture, bearer, id, "energyType=P-&startUtc=2026-01-01T01:00:00Z");

        Assert.Equal(
            (HttpStatusCode.NoContent, "P+ 2026-01-01T00:00Z 60 1.000 imported measured;P+ 2026-01-01T01:00Z 60 2.000 imported measured;P+ 2026-01-01T02:00Z 60 3.000 imported measured"),
            (response.StatusCode, await ImportApi.RowsAsync(fixture, id)));
    }

    [Theory]
    [InlineData("energyType=P%2B&startUtc=2026-01-01T01:15:00Z")]
    [InlineData("energyType=P%2B&startUtc=2026-01-01T01:00:00.005Z")]
    [InlineData("energyType=P%2B&startUtc=2026-01-01T01:00:00.0000001Z")]
    [InlineData("energyType=P%2B&startUtc=2026-01-01T03:00:00Z")]
    public async Task A_start_with_no_reading_is_a_404_Consumption_ReadingNotFound_and_deletes_nothing(string query)
    {
        (string bearer, Guid id) = await SeededAsync();

        using HttpResponseMessage response = await ReadingsApi.DeleteAsync(fixture, bearer, id, query);

        await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.NotFound, "Consumption.ReadingNotFound", Token);
        Assert.Equal(Both, await ImportApi.RowsAsync(fixture, id));
    }

    [Theory]
    [InlineData("energyType=P%2B&startUtc=2026-01-01T01:00:00+00:00", "startUtc")]
    [InlineData("energyType=P%2B&startUtc=2026-01-01T03:00:00%2B02:00", "startUtc")]
    [InlineData("energyType=P%2B&startUtc=2026-01-01T01:00:00", "startUtc")]
    [InlineData("energyType=P%2B&startUtc=garbage", "startUtc")]
    [InlineData("energyType=P%2B&startUtc=2026-13-45T00:00:00Z", "startUtc")]
    [InlineData("energyType=P%2B&startUtc=garbage%2B00:00", "startUtc")]
    [InlineData("energyType=P%2B", "startUtc")]
    [InlineData("energyType=P+&startUtc=2026-01-01T01:00:00Z", "energyType")]
    [InlineData("startUtc=2026-01-01T01:00:00Z", "energyType")]
    [InlineData("energyType=P%2B&startUtc=9000-12-31T22:00:00Z", "startUtc")]
    public async Task A_bad_query_is_a_400_Validation_Failed_naming_the_field_and_deletes_nothing(string query, string expectedKey)
    {
        (string bearer, Guid id) = await SeededAsync();

        using HttpResponseMessage response = await ReadingsApi.DeleteAsync(fixture, bearer, id, query);

        Assert.Equal((expectedKey, Both), (await ReadingsApi.ErrorKeysAsync(response, Token), await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task The_range_delete_removes_the_energy_types_readings_in_the_vilnius_days_and_answers_the_count()
    {
        (string bearer, Guid id) = await SeededAsync();

        // 2026-01-01 in Vilnius is [2025-12-31T22:00Z, 2026-01-01T22:00Z): hours 00, 01 and 02 are in; 2026-01-02 is after.
        using HttpResponseMessage response = await ReadingsApi.DeleteRangeAsync(fixture, bearer, id, ReadingsApi.RangeQuery("2026-01-01", "2026-01-01"));

        Assert.Equal(
            (HttpStatusCode.OK, "{\"deletedReadings\":3}", "P- 2026-01-01T01:00Z 60 9.000 imported measured"),
            (response.StatusCode, await response.Content.ReadAsStringAsync(Token), await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task A_range_with_no_readings_is_a_200_with_zero_deleted()
    {
        (string bearer, Guid id) = await SeededAsync();

        using HttpResponseMessage response = await ReadingsApi.DeleteRangeAsync(fixture, bearer, id, ReadingsApi.RangeQuery("2027-01-01", "2027-01-31"));

        Assert.Equal(
            (HttpStatusCode.OK, "{\"deletedReadings\":0}", Both),
            (response.StatusCode, await response.Content.ReadAsStringAsync(Token), await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task The_range_delete_over_the_23_hour_day_removes_23_hourly_readings_and_leaves_the_neighbours()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer);
        await ReadingsApi.SeedHourlyAsync(fixture, bearer, id, "2026-03-28T21:00:00Z", 25);

        using HttpResponseMessage response = await ReadingsApi.DeleteRangeAsync(fixture, bearer, id, ReadingsApi.RangeQuery("2026-03-29", "2026-03-29"));

        Assert.Equal(
            ("{\"deletedReadings\":23}", "P+ 2026-03-28T21:00Z 60 1.000 imported measured;P+ 2026-03-29T21:00Z 60 1.000 imported measured"),
            (await response.Content.ReadAsStringAsync(Token), await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task The_range_delete_over_the_25_hour_day_removes_25_hourly_readings_and_leaves_the_neighbours()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer);
        await ReadingsApi.SeedHourlyAsync(fixture, bearer, id, "2026-10-24T20:00:00Z", 27);

        using HttpResponseMessage response = await ReadingsApi.DeleteRangeAsync(fixture, bearer, id, ReadingsApi.RangeQuery("2026-10-25", "2026-10-25"));

        Assert.Equal(
            ("{\"deletedReadings\":25}", "P+ 2026-10-24T20:00Z 60 1.000 imported measured;P+ 2026-10-25T22:00Z 60 1.000 imported measured"),
            (await response.Content.ReadAsStringAsync(Token), await ImportApi.RowsAsync(fixture, id)));
    }

    [Theory]
    [InlineData("from=2026-01-01&to=2026-01-02", "energyType")]
    [InlineData("energyType=P%2B&to=2026-01-02", "from")]
    [InlineData("energyType=P%2B&from=2026-01-01", "to")]
    public async Task A_bad_range_query_is_a_400_Validation_Failed_naming_the_field_and_deletes_nothing(string query, string expectedKey)
    {
        (string bearer, Guid id) = await SeededAsync();

        using HttpResponseMessage response = await ReadingsApi.DeleteRangeAsync(fixture, bearer, id, query);

        Assert.Equal((expectedKey, Both), (await ReadingsApi.ErrorKeysAsync(response, Token), await ImportApi.RowsAsync(fixture, id)));
    }

    [Fact]
    public async Task A_range_delete_at_the_edge_of_the_years_is_a_200()
    {
        (string bearer, Guid id) = await SeededAsync();

        using HttpResponseMessage first = await ReadingsApi.DeleteRangeAsync(fixture, bearer, id, ReadingsApi.RangeQuery("0001-01-01", "0001-01-02"));
        using HttpResponseMessage last = await ReadingsApi.DeleteRangeAsync(fixture, bearer, id, ReadingsApi.RangeQuery("9000-12-31", "9000-12-31"));

        Assert.Equal(
            (HttpStatusCode.OK, HttpStatusCode.OK, "{\"deletedReadings\":0}"),
            (first.StatusCode, last.StatusCode, JsonSerializer.Serialize(await ConsumptionApi.ReadAsync(last)).Replace(" ", string.Empty, StringComparison.Ordinal)));
    }
}
