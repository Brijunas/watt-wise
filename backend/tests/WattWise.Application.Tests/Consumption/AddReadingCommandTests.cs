using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Application.Results;
using WattWise.Domain.Consumption;

using static WattWise.Application.Tests.Consumption.ReadingText;

namespace WattWise.Application.Tests.Consumption;

public class AddReadingCommandTests
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static AddReadingCommand Command(Guid objectId, Instant start, int resolution, decimal kwh, ConflictPolicy policy, Guid? accountId = null) =>
        new(accountId ?? AccountId, objectId, EnergyType.PPlus, start, resolution, kwh, policy);

    private static string Describe(AddedReading added) => $"{added.Outcome}|{ReadingText.Describe(added.Reading)}";

    [Fact]
    public async Task A_reading_with_nothing_in_its_slot_is_added_as_manual_and_measured_inside_the_object_lock()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);

        Result<AddedReading> result = await host.Mediator.Send(Command(stored.Id, Midnight, 60, 1.5m, ConflictPolicy.FillMissing), Token);

        Assert.Equal(
            (
                "Added|2026-01-01T00:00:00Z|60|1.5|Manual|Measured",
                "P+ 2026-01-01T00:00:00Z|60|1.5|Manual|Measured",
                "Begin,Lock,Read P+,Replace P+ del=0 ins=1,Commit"),
            (Describe(result.Value), Stored(host), string.Join(",", host.Calls)));
    }

    [Fact]
    public async Task Overwrite_replaces_the_stored_quarters_of_the_hour_with_the_manual_hour()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        host.Readings.Stored.AddRange([Made(stored.Id, Midnight, 15, 1m), Made(stored.Id, Midnight + Duration.FromMinutes(15), 15, 1m), Made(stored.Id, Midnight + Duration.FromHours(1), 15, 7m)]);

        Result<AddedReading> result = await host.Mediator.Send(Command(stored.Id, Midnight, 60, 2m, ConflictPolicy.Overwrite), Token);

        Assert.Equal(
            (
                "Replaced|2026-01-01T00:00:00Z|60|2|Manual|Measured",
                "P+ 2026-01-01T00:00:00Z|60|2|Manual|Measured,P+ 2026-01-01T01:00:00Z|15|7|Imported|Estimated",
                "Begin,Lock,Read P+,Replace P+ del=2 ins=1,Commit"),
            (Describe(result.Value), Stored(host), string.Join(",", host.Calls)));
    }

    [Fact]
    public async Task Fill_missing_over_a_stored_reading_is_unchanged_with_no_reading_and_writes_nothing()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        host.Readings.Stored.Add(Made(stored.Id, Midnight, 60, 1m));

        Result<AddedReading> result = await host.Mediator.Send(Command(stored.Id, Midnight + Duration.FromMinutes(30), 15, 9m, ConflictPolicy.FillMissing), Token);

        Assert.Equal(
            ("Unchanged|none", "P+ 2026-01-01T00:00:00Z|60|1|Imported|Estimated", "Begin,Lock,Read P+,Commit"),
            (Describe(result.Value), Stored(host), string.Join(",", host.Calls)));
    }

    [Fact]
    public async Task Another_energy_types_reading_in_the_slot_is_not_a_conflict()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        host.Readings.Stored.Add(Made(stored.Id, Midnight, 60, 1m, EnergyType.PMinus));

        Result<AddedReading> result = await host.Mediator.Send(Command(stored.Id, Midnight, 60, 2m, ConflictPolicy.FillMissing), Token);

        Assert.Equal("Added", result.Value.Outcome.ToString());
    }

    [Fact]
    public async Task An_unknown_object_is_ObjectNotFound_and_rolls_back()
    {
        using ConsumptionHost host = new();

        Result<AddedReading> result = await host.Mediator.Send(Command(Guid.NewGuid(), Midnight, 60, 1m, ConflictPolicy.Overwrite), Token);

        Assert.Equal(("Consumption.ObjectNotFound", "Begin,Lock,Rollback"), (result.Error.Code, string.Join(",", host.Calls)));
    }

    [Fact]
    public async Task Another_accounts_object_is_ObjectNotFound_and_its_readings_stay()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(OtherAccountId, "Theirs", null);
        host.Readings.Stored.Add(Made(stored.Id, Midnight, 60, 1m));

        Result<AddedReading> result = await host.Mediator.Send(Command(stored.Id, Midnight, 60, 5m, ConflictPolicy.Overwrite), Token);

        Assert.Equal(("Consumption.ObjectNotFound", "P+ 2026-01-01T00:00:00Z|60|1|Imported|Estimated"), (result.Error.Code, Stored(host)));
    }

    [Fact]
    public async Task An_invalid_command_is_a_validation_error_that_touches_no_port()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);

        Result<AddedReading> result = await host.Mediator.Send(Command(stored.Id, Midnight, 60, -1m, ConflictPolicy.Overwrite), Token);

        Assert.Equal(("Validation.Failed", ""), (result.Error.Code, string.Join(",", host.Calls)));
    }

    [Fact]
    public void The_command_prints_no_kWh_and_no_time()
    {
        AddReadingCommand command = Command(Guid.NewGuid(), Midnight, 15, 123456.789m, ConflictPolicy.Overwrite);

        Assert.Equal("AddReadingCommand { EnergyType = PPlus, ResolutionMinutes = 15, ConflictPolicy = Overwrite }", command.ToString());
    }

    [Fact]
    public void The_result_types_print_no_kWh()
    {
        ReadingSummary summary = new(Midnight, 15, 123456.789m, ReadingSource.Manual, ReadingQuality.Measured);

        Assert.Equal("ReadingSummary { ResolutionMinutes = 15, Source = Manual, Quality = Measured }", summary.ToString());
    }
}
