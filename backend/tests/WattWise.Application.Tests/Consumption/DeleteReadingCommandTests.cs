using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Application.Results;
using WattWise.Domain.Consumption;

using static WattWise.Application.Tests.Consumption.ReadingText;

namespace WattWise.Application.Tests.Consumption;

public class DeleteReadingCommandTests
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static DeleteReadingCommand Command(Guid objectId, string? start, string? energyType = "P+", Guid? accountId = null) =>
        new(accountId ?? AccountId, objectId, energyType, start);

    [Theory]
    [InlineData("2026-01-01T00:15:00Z")]
    [InlineData("2026-01-01T00:15:00+00:00")]
    public async Task Deleting_by_start_removes_only_that_reading_of_that_energy_type(string start)
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        host.Readings.Stored.AddRange(
        [
            Made(stored.Id, Midnight, 15, 1m),
            Made(stored.Id, Midnight + Duration.FromMinutes(15), 15, 2m),
            Made(stored.Id, Midnight + Duration.FromMinutes(15), 15, 3m, EnergyType.PMinus),
        ]);

        Result<Mediator.Unit> result = await host.Mediator.Send(Command(stored.Id, start), Token);

        Assert.Equal(
            (true, "P+ 2026-01-01T00:00:00Z|15|1|Imported|Estimated,P- 2026-01-01T00:15:00Z|15|3|Imported|Estimated", "Begin,Lock,Delete P+,Commit"),
            (result.IsSuccess, Stored(host), string.Join(",", host.Calls)));
    }

    [Fact]
    public async Task Deleting_the_P_minus_reading_uses_the_energy_type_given()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        host.Readings.Stored.AddRange([Made(stored.Id, Midnight, 15, 1m), Made(stored.Id, Midnight, 15, 3m, EnergyType.PMinus)]);

        Result<Mediator.Unit> result = await host.Mediator.Send(Command(stored.Id, "2026-01-01T00:00:00Z", "P-"), Token);

        Assert.Equal((true, "P+ 2026-01-01T00:00:00Z|15|1|Imported|Estimated"), (result.IsSuccess, Stored(host)));
    }

    [Fact]
    public async Task A_start_with_no_reading_is_ReadingNotFound_and_rolls_back()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);

        Result<Mediator.Unit> result = await host.Mediator.Send(Command(stored.Id, "2026-01-01T00:15:00Z"), Token);

        Assert.Equal(("Consumption.ReadingNotFound", "Begin,Lock,Delete P+,Rollback"), (result.Error.Code, string.Join(",", host.Calls)));
    }

    [Fact]
    public async Task A_start_off_a_quarter_hour_is_ReadingNotFound_without_asking_the_port()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);

        Result<Mediator.Unit> result = await host.Mediator.Send(Command(stored.Id, "2026-01-01T00:00:00.005Z"), Token);

        Assert.Equal(("Consumption.ReadingNotFound", "Begin,Lock,Rollback"), (result.Error.Code, string.Join(",", host.Calls)));
    }

    [Fact]
    public async Task An_unknown_object_is_ObjectNotFound()
    {
        using ConsumptionHost host = new();

        Result<Mediator.Unit> result = await host.Mediator.Send(Command(Guid.NewGuid(), "2026-01-01T00:00:00Z"), Token);

        Assert.Equal(("Consumption.ObjectNotFound", "Begin,Lock,Rollback"), (result.Error.Code, string.Join(",", host.Calls)));
    }

    [Fact]
    public async Task Another_accounts_object_is_ObjectNotFound_and_its_reading_stays()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(OtherAccountId, "Theirs", null);
        host.Readings.Stored.Add(Made(stored.Id, Midnight, 15, 1m));

        Result<Mediator.Unit> result = await host.Mediator.Send(Command(stored.Id, "2026-01-01T00:00:00Z"), Token);

        Assert.Equal(("Consumption.ObjectNotFound", "P+ 2026-01-01T00:00:00Z|15|1|Imported|Estimated"), (result.Error.Code, Stored(host)));
    }

    [Fact]
    public async Task An_invalid_command_is_a_validation_error_that_touches_no_port()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);

        Result<Mediator.Unit> result = await host.Mediator.Send(Command(stored.Id, "nonsense"), Token);

        Assert.Equal(("Validation.Failed", ""), (result.Error.Code, string.Join(",", host.Calls)));
    }
}
