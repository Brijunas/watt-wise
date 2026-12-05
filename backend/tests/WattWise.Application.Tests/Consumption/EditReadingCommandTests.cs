using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Application.Results;
using WattWise.Domain.Consumption;

using static WattWise.Application.Tests.Consumption.ReadingText;

namespace WattWise.Application.Tests.Consumption;

public class EditReadingCommandTests
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static EditReadingCommand Command(Guid objectId, Instant start, decimal kwh, Guid? accountId = null, EnergyType energyType = EnergyType.PPlus) =>
        new(accountId ?? AccountId, objectId, energyType, start, kwh);

    [Fact]
    public async Task Editing_an_imported_hour_sets_the_kWh_and_makes_it_manual_and_measured_keeping_its_resolution()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        host.Readings.Stored.AddRange([Made(stored.Id, Midnight, 60, 1m), Made(stored.Id, Midnight + Duration.FromHours(1), 60, 2m)]);

        Result<ReadingSummary> result = await host.Mediator.Send(Command(stored.Id, Midnight, 4.5m), Token);

        Assert.Equal(
            (
                "2026-01-01T00:00:00Z|60|4.5|Manual|Measured",
                "P+ 2026-01-01T00:00:00Z|60|4.5|Manual|Measured,P+ 2026-01-01T01:00:00Z|60|2|Imported|Estimated",
                "Begin,Lock,Update P+,Commit"),
            (Describe(result.Value), Stored(host), string.Join(",", host.Calls)));
    }

    [Fact]
    public async Task A_start_with_no_reading_is_ReadingNotFound_and_rolls_back()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        host.Readings.Stored.Add(Made(stored.Id, Midnight, 60, 1m, EnergyType.PMinus));

        Result<ReadingSummary> result = await host.Mediator.Send(Command(stored.Id, Midnight, 4m), Token);

        Assert.Equal(
            ("Consumption.ReadingNotFound", "Begin,Lock,Update P+,Rollback", "P- 2026-01-01T00:00:00Z|60|1|Imported|Estimated"),
            (result.Error.Code, string.Join(",", host.Calls), Stored(host)));
    }

    [Fact]
    public async Task A_start_off_a_quarter_hour_is_ReadingNotFound_without_asking_the_port()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        host.Readings.Stored.Add(Made(stored.Id, Midnight, 15, 1m));

        Result<ReadingSummary> result = await host.Mediator.Send(Command(stored.Id, Midnight + Duration.FromMilliseconds(5), 4m), Token);

        Assert.Equal(("Consumption.ReadingNotFound", "Begin,Lock,Rollback"), (result.Error.Code, string.Join(",", host.Calls)));
    }

    [Fact]
    public async Task An_unknown_object_is_ObjectNotFound_even_for_a_start_off_a_quarter_hour()
    {
        using ConsumptionHost host = new();

        Result<ReadingSummary> result = await host.Mediator.Send(Command(Guid.NewGuid(), Midnight + Duration.FromMilliseconds(5), 4m), Token);

        Assert.Equal(("Consumption.ObjectNotFound", "Begin,Lock,Rollback"), (result.Error.Code, string.Join(",", host.Calls)));
    }

    [Fact]
    public async Task Another_accounts_object_is_ObjectNotFound_and_its_reading_stays()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(OtherAccountId, "Theirs", null);
        host.Readings.Stored.Add(Made(stored.Id, Midnight, 60, 1m));

        Result<ReadingSummary> result = await host.Mediator.Send(Command(stored.Id, Midnight, 9m), Token);

        Assert.Equal(("Consumption.ObjectNotFound", "P+ 2026-01-01T00:00:00Z|60|1|Imported|Estimated"), (result.Error.Code, Stored(host)));
    }

    [Fact]
    public async Task An_invalid_command_is_a_validation_error_that_touches_no_port()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);

        Result<ReadingSummary> result = await host.Mediator.Send(Command(stored.Id, Midnight, -1m), Token);

        Assert.Equal(("Validation.Failed", ""), (result.Error.Code, string.Join(",", host.Calls)));
    }

    [Fact]
    public void The_command_prints_no_kWh()
    {
        Assert.Equal("EditReadingCommand { EnergyType = PMinus }", Command(Guid.NewGuid(), Midnight, 123456.789m, energyType: EnergyType.PMinus).ToString());
    }
}
