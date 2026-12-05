using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Application.Results;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Tests.Consumption;

public class ImportReadingsCommandTests
{
    private static readonly Guid AccountId = Guid.Parse("00000000-0000-0000-0000-0000000000a1");
    private static readonly Guid OtherAccountId = Guid.Parse("00000000-0000-0000-0000-0000000000a2");
    private static readonly Instant Midnight = Instant.FromUtc(2026, 1, 1, 0, 0);

    private static readonly Error ObjectNotFound = new("Consumption.ObjectNotFound", "The consumption object does not exist.", ErrorType.NotFound);

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static ImportSeries Series(EnergyType energyType, params decimal?[] values) =>
        new(energyType, 15, Midnight, values, []);

    private static ImportReadingsCommand Command(
        Guid objectId,
        ImportSeries[] series,
        ConflictPolicy policy = ConflictPolicy.Overwrite,
        bool dryRun = false,
        decimal? power = null,
        Guid? accountId = null) =>
        new(accountId ?? AccountId, objectId, series, power, policy, dryRun);

    private static void Store(ConsumptionHost host, Guid objectId, EnergyType energyType, int quarter, decimal kwh, ReadingSource source = ReadingSource.Imported) =>
        host.Readings.Stored.Add(Reading.Create(objectId, energyType, Midnight + Duration.FromMinutes(quarter * 15), 15, kwh, source, ReadingQuality.Measured));

    /// <summary>The summary as <c>dryRun|new/identical/differing/manual/written|samples|power change</c>.</summary>
    private static string Describe(ImportSummary summary) =>
        $"{summary.DryRun}|{summary.NewReadings}/{summary.IdenticalReadings}/{summary.DifferingReadings}/{summary.DifferingManualReadings}/{summary.WrittenReadings}"
        + $"|{string.Join(";", summary.Samples.Select(sample => $"{EnergyTypeCodes.ToCode(sample.EnergyType)}@{sample.StartUtc.InUtc().TimeOfDay:HH:mm}"))}"
        + $"|{(summary.PermittedPowerChange is { } change ? $"{change.FromKw?.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? "none"}->{change.ToKw}" : "no change")}";

    /// <summary>The stored readings of the host as <c>P+@HH:mm=kWh</c>, ordered by type then time.</summary>
    private static string StoredReadings(ConsumptionHost host) =>
        string.Join(
            ",",
            host.Readings.Stored
                .OrderBy(reading => reading.EnergyType).ThenBy(reading => reading.StartUtc)
                .Select(reading => $"{EnergyTypeCodes.ToCode(reading.EnergyType)}@{reading.StartUtc.InUtc().TimeOfDay:HH:mm}={reading.Kwh}"));

    [Fact]
    public async Task A_dry_run_reports_the_summary_and_writes_nothing()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        Store(host, stored.Id, EnergyType.PPlus, 0, 1m);

        Result<ImportSummary> result = await host.Mediator.Send(
            Command(stored.Id, [Series(EnergyType.PPlus, 2m, 3m)], dryRun: true, power: 7.5m), Token);

        Assert.Equal(
            ("True|1/0/1/0/2|P+@00:00|none->7.5", "P+@00:00=1", "Get,Read P+", 0, "Home|none"),
            (Describe(result.Value), StoredReadings(host), string.Join(",", host.Calls), host.UnitOfWork.SaveCalls, host.StoredOf(AccountId)));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task An_unknown_object_is_ObjectNotFound_and_nothing_is_written(bool dryRun)
    {
        using ConsumptionHost host = new();

        Result<ImportSummary> result = await host.Mediator.Send(Command(Guid.NewGuid(), [Series(EnergyType.PPlus, 1m)], dryRun: dryRun), Token);

        Assert.Equal((ObjectNotFound, "", 0), (result.Error, StoredReadings(host), host.UnitOfWork.SaveCalls));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Another_accounts_object_is_ObjectNotFound_and_its_readings_stay(bool dryRun)
    {
        using ConsumptionHost host = new();
        ConsumptionObject foreign = host.Store(OtherAccountId, "Home", 5m);
        Store(host, foreign.Id, EnergyType.PPlus, 0, 1m);

        Result<ImportSummary> result = await host.Mediator.Send(
            Command(foreign.Id, [Series(EnergyType.PPlus, 2m)], dryRun: dryRun, power: 9m), Token);

        Assert.Equal((ObjectNotFound, "P+@00:00=1", "Home|5"), (result.Error, StoredReadings(host), host.StoredOf(OtherAccountId)));
    }

    [Fact]
    public async Task A_commit_locks_the_object_inside_the_transaction_plans_the_series_in_energy_type_order_and_saves_once()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);

        // The file lists P- before P+; P+ is planned and written first.
        Result<ImportSummary> result = await host.Mediator.Send(
            Command(stored.Id, [Series(EnergyType.PMinus, 5m), Series(EnergyType.PPlus, 1m, 2m)], power: 7.5m), Token);

        Assert.Equal(
            ("False|3/0/0/0/3||none->7.5", "P+@00:00=1,P+@00:15=2,P-@00:00=5", "Begin,Lock,Read P+,Read P-,Replace P+ del=0 ins=2,Replace P- del=0 ins=1,Save,Commit", "Home|7.5"),
            (Describe(result.Value), StoredReadings(host), string.Join(",", host.Calls), host.StoredOf(AccountId)));
    }

    [Fact]
    public async Task A_commit_of_what_is_already_stored_replaces_nothing_but_still_saves_once()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", 5m);
        Store(host, stored.Id, EnergyType.PPlus, 0, 1m);

        Result<ImportSummary> result = await host.Mediator.Send(Command(stored.Id, [Series(EnergyType.PPlus, 1m)], power: 5m), Token);

        Assert.Equal(
            ("False|0/1/0/0/0||no change", "Begin,Lock,Read P+,Save,Commit"),
            (Describe(result.Value), string.Join(",", host.Calls)));
    }

    [Fact]
    public async Task Only_a_series_with_something_to_write_is_replaced()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        Store(host, stored.Id, EnergyType.PPlus, 0, 1m);

        await host.Mediator.Send(Command(stored.Id, [Series(EnergyType.PPlus, 1m), Series(EnergyType.PMinus, 4m)]), Token);

        Assert.Equal("Begin,Lock,Read P+,Read P-,Replace P- del=0 ins=1,Save,Commit", string.Join(",", host.Calls));
    }

    [Fact]
    public async Task A_differing_reading_under_overwrite_is_replaced_and_under_fill_missing_kept()
    {
        using ConsumptionHost overwrite = new();
        ConsumptionObject first = overwrite.Store(AccountId, "Home", null);
        Store(overwrite, first.Id, EnergyType.PPlus, 0, 1m);
        using ConsumptionHost fill = new();
        ConsumptionObject second = fill.Store(AccountId, "Home", null);
        Store(fill, second.Id, EnergyType.PPlus, 0, 1m);

        await overwrite.Mediator.Send(Command(first.Id, [Series(EnergyType.PPlus, 2m)]), Token);
        await fill.Mediator.Send(Command(second.Id, [Series(EnergyType.PPlus, 2m)], ConflictPolicy.FillMissing), Token);

        Assert.Equal(("P+@00:00=2", "P+@00:00=1"), (StoredReadings(overwrite), StoredReadings(fill)));
    }

    [Fact]
    public async Task The_summary_adds_up_the_series_and_keeps_the_first_five_samples_with_P_plus_first()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        for (int quarter = 0; quarter < 3; quarter++)
        {
            Store(host, stored.Id, EnergyType.PPlus, quarter, 1m);
            Store(host, stored.Id, EnergyType.PMinus, quarter, 1m, ReadingSource.Manual);
        }

        Result<ImportSummary> result = await host.Mediator.Send(
            Command(stored.Id, [Series(EnergyType.PMinus, 2m, 2m, 2m), Series(EnergyType.PPlus, 2m, 2m, 2m)], ConflictPolicy.FillMissing, dryRun: true), Token);

        Assert.Equal("True|0/0/6/3/0|P+@00:00;P+@00:15;P+@00:30;P-@00:00;P-@00:15|no change", Describe(result.Value));
    }

    [Fact]
    public async Task Identical_and_manual_differing_readings_of_both_series_are_added_up()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        foreach (EnergyType type in new[] { EnergyType.PPlus, EnergyType.PMinus })
        {
            Store(host, stored.Id, type, 0, 1m);
            Store(host, stored.Id, type, 1, 1m, ReadingSource.Manual);
        }

        Result<ImportSummary> result = await host.Mediator.Send(
            Command(stored.Id, [Series(EnergyType.PPlus, 1m, 2m), Series(EnergyType.PMinus, 1m, 2m)], ConflictPolicy.FillMissing, dryRun: true), Token);

        Assert.Equal("True|0/2/2/2/0|P+@00:15;P-@00:15|no change", Describe(result.Value));
    }

    [Fact]
    public async Task A_reading_of_zero_kwh_is_a_real_reading_and_is_written()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);

        Result<ImportSummary> result = await host.Mediator.Send(Command(stored.Id, [Series(EnergyType.PPlus, 0m)]), Token);

        Assert.Equal(("False|1/0/0/0/1||no change", "P+@00:00=0"), (Describe(result.Value), StoredReadings(host)));
    }

    [Fact]
    public void The_text_form_of_a_command_never_shows_the_readings_or_the_power()
    {
        ImportReadingsCommand command = Command(Guid.NewGuid(), [Series(EnergyType.PPlus, 123456.789m)], power: 77.777m);

        Assert.Equal("ImportReadingsCommand { Series = 1, ConflictPolicy = Overwrite, DryRun = False }", command.ToString());
    }

    [Theory]
    [InlineData(ConflictPolicy.Overwrite)]
    [InlineData(ConflictPolicy.FillMissing)]
    public async Task A_power_in_the_file_fills_an_object_with_none_under_either_policy(ConflictPolicy policy)
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);

        Result<ImportSummary> result = await host.Mediator.Send(Command(stored.Id, [Series(EnergyType.PPlus, 1m)], policy, power: 7.5m), Token);

        Assert.Equal(("none->7.5", "Home|7.5"), (Describe(result.Value).Split('|')[^1], host.StoredOf(AccountId)));
    }

    [Theory]
    [InlineData(ConflictPolicy.Overwrite)]
    [InlineData(ConflictPolicy.FillMissing)]
    public async Task A_power_in_the_file_that_differs_updates_the_stored_one_under_either_policy(ConflictPolicy policy)
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", 5m);

        Result<ImportSummary> result = await host.Mediator.Send(Command(stored.Id, [Series(EnergyType.PPlus, 1m)], policy, power: 7.5m), Token);

        Assert.Equal(("5->7.5", "Home|7.5"), (Describe(result.Value).Split('|')[^1], host.StoredOf(AccountId)));
    }

    [Fact]
    public async Task A_power_in_the_file_equal_to_the_stored_one_is_no_change()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", 5m);

        Result<ImportSummary> result = await host.Mediator.Send(Command(stored.Id, [Series(EnergyType.PPlus, 1m)], power: 5.000m), Token);

        Assert.Equal(("no change", "Home|5"), (Describe(result.Value).Split('|')[^1], host.StoredOf(AccountId)));
    }

    [Fact]
    public async Task No_power_in_the_file_leaves_the_stored_one_alone()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", 5m);

        Result<ImportSummary> result = await host.Mediator.Send(Command(stored.Id, [Series(EnergyType.PPlus, 1m)]), Token);

        Assert.Equal(("no change", "Home|5"), (Describe(result.Value).Split('|')[^1], host.StoredOf(AccountId)));
    }

    [Fact]
    public async Task An_invalid_command_is_a_validation_error_that_touches_no_port()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", 5m);

        Result<ImportSummary> result = await host.Mediator.Send(Command(stored.Id, [Series(EnergyType.PPlus, -1m)]), Token);

        Assert.Equal(("Validation.Failed", "", 0), (result.Error.Code, string.Join(",", host.Calls), host.UnitOfWork.SaveCalls));
    }
}
