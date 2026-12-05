using WattWise.Application.Consumption;
using WattWise.Application.Results;
using WattWise.Domain.Consumption;

using Unit = Mediator.Unit;

namespace WattWise.Application.Tests.Consumption;

public class DeleteConsumptionObjectCommandTests
{
    private static readonly Guid AccountId = Guid.Parse("00000000-0000-0000-0000-0000000000a1");
    private static readonly Guid OtherAccountId = Guid.Parse("00000000-0000-0000-0000-0000000000a2");

    private static readonly Error ObjectNotFound = new("Consumption.ObjectNotFound", "The consumption object does not exist.", ErrorType.NotFound);

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task An_object_of_the_account_is_removed_and_saved_once()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        host.Store(AccountId, "Cabin", null);

        Result<Unit> result = await host.Mediator.Send(new DeleteConsumptionObjectCommand(AccountId, stored.Id), Token);

        Assert.Equal((true, "Cabin|none", 1), (result.IsSuccess, host.StoredOf(AccountId), host.UnitOfWork.SaveCalls));
    }

    [Fact]
    public async Task An_unknown_id_is_ObjectNotFound()
    {
        using ConsumptionHost host = new();

        Result<Unit> result = await host.Mediator.Send(new DeleteConsumptionObjectCommand(AccountId, Guid.NewGuid()), Token);

        Assert.Equal((ObjectNotFound, 0), (result.Error, host.UnitOfWork.SaveCalls));
    }

    [Fact]
    public async Task Another_accounts_object_is_ObjectNotFound_and_is_kept()
    {
        using ConsumptionHost host = new();
        ConsumptionObject foreign = host.Store(OtherAccountId, "Home", null);

        Result<Unit> result = await host.Mediator.Send(new DeleteConsumptionObjectCommand(AccountId, foreign.Id), Token);

        Assert.Equal((ObjectNotFound, "Home|none"), (result.Error, host.StoredOf(OtherAccountId)));
    }

    [Fact]
    public async Task An_object_deleted_by_another_request_since_the_load_is_ObjectNotFound()
    {
        using ConsumptionHost host = new();
        ConsumptionObject stored = host.Store(AccountId, "Home", null);
        host.UnitOfWork.FailWith = new ConcurrencyConflictException();

        Result<Unit> result = await host.Mediator.Send(new DeleteConsumptionObjectCommand(AccountId, stored.Id), Token);

        Assert.Equal(ObjectNotFound, result.Error);
    }
}
