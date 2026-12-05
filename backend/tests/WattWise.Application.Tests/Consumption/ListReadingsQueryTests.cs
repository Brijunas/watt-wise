using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Application.Results;
using WattWise.Domain.Consumption;

using static WattWise.Application.Tests.Consumption.ReadingText;

namespace WattWise.Application.Tests.Consumption;

public class ListReadingsQueryTests
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    // 2026-01-01 to 2026-01-31 in Vilnius (UTC+2) is [2025-12-31T22:00Z, 2026-01-31T22:00Z).
    private static readonly Instant RangeStart = Instant.FromUtc(2025, 12, 31, 22, 0);

    private static ListReadingsQuery Query(Guid objectId, string? cursor = null, string? energyType = "P+", Guid? accountId = null) =>
        new(accountId ?? AccountId, objectId, energyType, "2026-01-01", "2026-01-31", cursor);

    private static void StoreQuarters(ConsumptionHost host, Guid objectId, int count) =>
        host.Queries.Readings.AddRange(Enumerable.Range(0, count).Select(index => Made(objectId, RangeStart + Duration.FromMinutes(index * 15), 15, 1m)));

    private static string Describe(ReadingsPage page) =>
        $"{page.Readings.Count}|{(page.Readings.Count == 0 ? "-" : ReadingText.Describe(page.Readings[^1]))}|{page.NextCursor ?? "null"}|{page.TotalReadings}|{page.FirstStartUtc?.ToString() ?? "null"}|{page.LastStartUtc?.ToString() ?? "null"}";

    [Fact]
    public async Task A_range_with_fewer_readings_than_a_page_has_no_next_cursor_and_asks_for_one_more_than_the_page()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        StoreQuarters(host, stored.Id, 3);

        Result<ReadingsPage> result = await host.Mediator.Send(Query(stored.Id), Token);

        Assert.Equal(
            (
                "3|2025-12-31T22:30:00Z|15|1|Imported|Estimated|null|3|2025-12-31T22:00:00Z|2025-12-31T22:30:00Z",
                "P+ 2025-12-31T22:00:00Z 2026-01-31T22:00:00Z - 1001",
                "Get"),
            (Describe(result.Value), string.Join(";", host.Queries.PageRequests), string.Join(",", host.Calls)));
    }

    [Fact]
    public async Task Exactly_1000_readings_are_one_page_with_no_next_cursor()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        StoreQuarters(host, stored.Id, 1000);

        Result<ReadingsPage> result = await host.Mediator.Send(Query(stored.Id), Token);

        Assert.Equal(
            "1000|2026-01-11T07:45:00Z|15|1|Imported|Estimated|null|1000|2025-12-31T22:00:00Z|2026-01-11T07:45:00Z",
            Describe(result.Value));
    }

    [Fact]
    public async Task A_1001st_reading_makes_the_page_1000_and_the_cursor_the_last_start_with_Z_and_the_total_counts_them_all()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        StoreQuarters(host, stored.Id, 1001);

        Result<ReadingsPage> result = await host.Mediator.Send(Query(stored.Id), Token);

        // The 1000th reading starts 999 quarters = 249 h 45 min after 2025-12-31T22:00Z, on 2026-01-11 at 07:45Z; the 1001st at 08:00Z.
        Assert.Equal(
            "1000|2026-01-11T07:45:00Z|15|1|Imported|Estimated|2026-01-11T07:45:00Z|1001|2025-12-31T22:00:00Z|2026-01-11T08:00:00Z",
            Describe(result.Value));
    }

    [Fact]
    public async Task The_cursor_is_passed_on_as_the_start_to_come_after_and_the_last_page_has_none()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        StoreQuarters(host, stored.Id, 1001);

        Result<ReadingsPage> result = await host.Mediator.Send(Query(stored.Id, "2026-01-11T07:45:00Z"), Token);

        Assert.Equal(
            ("1|2026-01-11T08:00:00Z|15|1|Imported|Estimated|null|1001|2025-12-31T22:00:00Z|2026-01-11T08:00:00Z", "P+ 2025-12-31T22:00:00Z 2026-01-31T22:00:00Z 2026-01-11T07:45:00Z 1001"),
            (Describe(result.Value), string.Join(";", host.Queries.PageRequests)));
    }

    [Fact]
    public async Task The_extent_covers_all_time_not_the_range_and_the_other_energy_type_is_ignored()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        host.Queries.Readings.AddRange(
        [
            Made(stored.Id, Instant.FromUtc(2024, 5, 1, 0, 0), 60, 1m),
            Made(stored.Id, RangeStart, 60, 1m),
            Made(stored.Id, Instant.FromUtc(2027, 5, 1, 0, 0), 60, 1m),
            Made(stored.Id, Instant.FromUtc(2020, 1, 1, 0, 0), 60, 1m, EnergyType.PMinus),
        ]);

        Result<ReadingsPage> result = await host.Mediator.Send(Query(stored.Id), Token);

        Assert.Equal(
            "1|2025-12-31T22:00:00Z|60|1|Imported|Estimated|null|1|2024-05-01T00:00:00Z|2027-05-01T00:00:00Z",
            Describe(result.Value));
    }

    [Fact]
    public async Task A_range_with_no_readings_has_no_extent()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);

        Result<ReadingsPage> result = await host.Mediator.Send(Query(stored.Id), Token);

        Assert.Equal("0|-|null|0|null|null", Describe(result.Value));
    }

    [Fact]
    public async Task An_unknown_object_is_ObjectNotFound_without_querying_readings()
    {
        using ConsumptionHost host = new();

        Result<ReadingsPage> result = await host.Mediator.Send(Query(Guid.NewGuid()), Token);

        Assert.Equal(("Consumption.ObjectNotFound", 0), (result.Error.Code, host.Queries.PageRequests.Count));
    }

    [Fact]
    public async Task Another_accounts_object_is_ObjectNotFound()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(OtherAccountId, "Theirs", null);
        StoreQuarters(host, stored.Id, 2);

        Result<ReadingsPage> result = await host.Mediator.Send(Query(stored.Id), Token);

        Assert.Equal("Consumption.ObjectNotFound", result.Error.Code);
    }

    [Fact]
    public async Task An_invalid_query_is_a_validation_error_that_touches_no_port()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);

        Result<ReadingsPage> result = await host.Mediator.Send(Query(stored.Id, energyType: "P"), Token);

        Assert.Equal(("Validation.Failed", ""), (result.Error.Code, string.Join(",", host.Calls)));
    }
}
