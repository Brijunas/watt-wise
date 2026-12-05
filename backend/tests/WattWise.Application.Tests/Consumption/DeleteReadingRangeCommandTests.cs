using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Application.Results;
using WattWise.Domain.Consumption;

using static WattWise.Application.Tests.Consumption.ReadingText;

namespace WattWise.Application.Tests.Consumption;

public class DeleteReadingRangeCommandTests
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    // 2026-10-25 in Vilnius is [2026-10-24T21:00Z, 2026-10-25T22:00Z), 25 hours.
    private static readonly Instant DayStart = Instant.FromUtc(2026, 10, 24, 21, 0);

    private static DeleteReadingRangeCommand Command(Guid objectId, string? from, string? to, string? energyType = "P+", Guid? accountId = null) =>
        new(accountId ?? AccountId, objectId, energyType, from, to);

    [Fact]
    public async Task A_range_deletes_the_energy_types_readings_in_the_vilnius_days_and_answers_the_count()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        host.Readings.Stored.AddRange(
        [
            Made(stored.Id, DayStart - Duration.FromHours(1), 60, 1m),
            .. Enumerable.Range(0, 25).Select(hour => Made(stored.Id, DayStart + Duration.FromHours(hour), 60, 2m)),
            Made(stored.Id, DayStart + Duration.FromHours(25), 60, 3m),
            Made(stored.Id, DayStart, 60, 4m, EnergyType.PMinus),
        ]);

        Result<int> result = await host.Mediator.Send(Command(stored.Id, "2026-10-25", "2026-10-25"), Token);

        Assert.Equal(
            (25, "P+ 2026-10-24T20:00:00Z|60|1|Imported|Estimated,P+ 2026-10-25T22:00:00Z|60|3|Imported|Estimated,P- 2026-10-24T21:00:00Z|60|4|Imported|Estimated", "Begin,Lock,DeleteRange P+,Commit"),
            (result.Value, Stored(host), string.Join(",", host.Calls)));
    }

    [Fact]
    public async Task A_range_with_no_readings_answers_zero()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);

        Result<int> result = await host.Mediator.Send(Command(stored.Id, "2026-10-25", "2026-10-25"), Token);

        Assert.Equal((true, 0), (result.IsSuccess, result.Value));
    }

    [Fact]
    public async Task An_unknown_object_is_ObjectNotFound()
    {
        using ConsumptionHost host = new();

        Result<int> result = await host.Mediator.Send(Command(Guid.NewGuid(), "2026-10-25", "2026-10-25"), Token);

        Assert.Equal(("Consumption.ObjectNotFound", "Begin,Lock,Rollback"), (result.Error.Code, string.Join(",", host.Calls)));
    }

    [Fact]
    public async Task Another_accounts_object_is_ObjectNotFound_and_its_readings_stay()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(OtherAccountId, "Theirs", null);
        host.Readings.Stored.Add(Made(stored.Id, DayStart, 60, 1m));

        Result<int> result = await host.Mediator.Send(Command(stored.Id, "2026-10-25", "2026-10-25"), Token);

        Assert.Equal(("Consumption.ObjectNotFound", "P+ 2026-10-24T21:00:00Z|60|1|Imported|Estimated"), (result.Error.Code, Stored(host)));
    }

    [Fact]
    public async Task An_invalid_range_is_a_validation_error_that_touches_no_port()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);

        Result<int> result = await host.Mediator.Send(Command(stored.Id, "2026-10-26", "2026-10-25"), Token);

        Assert.Equal(("Validation.Failed", ""), (result.Error.Code, string.Join(",", host.Calls)));
    }
}
