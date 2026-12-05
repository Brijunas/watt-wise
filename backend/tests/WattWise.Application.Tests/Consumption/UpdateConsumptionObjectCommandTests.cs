using WattWise.Application.Consumption;
using WattWise.Application.Results;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Tests.Consumption;

public class UpdateConsumptionObjectCommandTests
{
    private static readonly Guid AccountId = Guid.Parse("00000000-0000-0000-0000-0000000000a1");
    private static readonly Guid OtherAccountId = Guid.Parse("00000000-0000-0000-0000-0000000000a2");

    private static readonly Error NameTaken = new("Consumption.NameTaken", "The account already has a consumption object with this name.", ErrorType.Conflict);
    private static readonly Error ObjectNotFound = new("Consumption.ObjectNotFound", "The consumption object does not exist.", ErrorType.NotFound);

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task The_name_and_the_power_are_replaced_and_returned()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", 5m);

        Result<ConsumptionObjectSummary> result = await host.Mediator.Send(new UpdateConsumptionObjectCommand(AccountId, stored.Id, " Summer house ", 3.25m), Token);

        Assert.Equal(
            (new ConsumptionObjectSummary(stored.Id, "Summer house", 3.25m), "Summer house|3.25", 1),
            (result.Value, host.StoredOf(AccountId), host.UnitOfWork.SaveCalls));
    }

    [Fact]
    public async Task No_power_clears_the_stored_one()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", 5m);

        await host.Mediator.Send(new UpdateConsumptionObjectCommand(AccountId, stored.Id, "Home", null), Token);

        Assert.Equal("Home|none", host.StoredOf(AccountId));
    }

    [Fact]
    public async Task Renaming_an_object_to_its_own_name_in_other_letters_succeeds()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "home", null);

        Result<ConsumptionObjectSummary> result = await host.Mediator.Send(new UpdateConsumptionObjectCommand(AccountId, stored.Id, "HOME", null), Token);

        Assert.Equal((true, "HOME|none"), (result.IsSuccess, host.StoredOf(AccountId)));
    }

    [Fact]
    public async Task A_name_another_object_of_the_account_has_is_NameTaken_and_the_object_is_unchanged()
    {
        using ConsumptionHost host = new();
        host.Store(AccountId, "Šilas", null);
        ConsumptionObject stored = host.Store(AccountId, "Home", 5m);

        Result<ConsumptionObjectSummary> result = await host.Mediator.Send(new UpdateConsumptionObjectCommand(AccountId, stored.Id, "ŠILAS", 9m), Token);

        Assert.Equal((NameTaken, "Šilas|none,Home|5", 0), (result.Error, host.StoredOf(AccountId), host.UnitOfWork.SaveCalls));
    }

    [Fact]
    public async Task An_unknown_id_is_ObjectNotFound()
    {
        using ConsumptionHost host = new();

        Result<ConsumptionObjectSummary> result = await host.Mediator.Send(new UpdateConsumptionObjectCommand(AccountId, Guid.NewGuid(), "Home", null), Token);

        Assert.Equal((ObjectNotFound, 0), (result.Error, host.UnitOfWork.SaveCalls));
    }

    [Fact]
    public async Task Another_accounts_object_is_ObjectNotFound_and_stays_as_it_was()
    {
        using ConsumptionHost host = new();
        ConsumptionObject foreign = host.Store(OtherAccountId, "Home", 5m);

        Result<ConsumptionObjectSummary> result = await host.Mediator.Send(new UpdateConsumptionObjectCommand(AccountId, foreign.Id, "Taken over", null), Token);

        Assert.Equal((ObjectNotFound, "Home|5"), (result.Error, host.StoredOf(OtherAccountId)));
    }

    [Fact]
    public async Task A_name_stored_by_another_request_since_the_check_is_NameTaken()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        host.UnitOfWork.FailWith = new UniqueConflictException();

        Result<ConsumptionObjectSummary> result = await host.Mediator.Send(new UpdateConsumptionObjectCommand(AccountId, stored.Id, "Cabin", null), Token);

        Assert.Equal(NameTaken, result.Error);
    }

    [Fact]
    public async Task An_object_deleted_by_another_request_since_the_load_is_ObjectNotFound()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        host.UnitOfWork.FailWith = new ConcurrencyConflictException();

        Result<ConsumptionObjectSummary> result = await host.Mediator.Send(new UpdateConsumptionObjectCommand(AccountId, stored.Id, "Cabin", null), Token);

        Assert.Equal(ObjectNotFound, result.Error);
    }

    [Fact]
    public async Task An_invalid_request_is_a_validation_error_and_changes_nothing()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", 5m);

        Result<ConsumptionObjectSummary> result = await host.Mediator.Send(new UpdateConsumptionObjectCommand(AccountId, stored.Id, "Home", 0m), Token);

        Assert.Equal(
            ("Validation.Failed", "Home|5", 0),
            (result.Error.Code, host.StoredOf(AccountId), host.UnitOfWork.SaveCalls));
    }
}
