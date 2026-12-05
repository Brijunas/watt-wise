using WattWise.Application.Consumption;
using WattWise.Application.Results;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Tests.Consumption;

public class CreateConsumptionObjectCommandTests
{
    private static readonly Guid AccountId = Guid.Parse("00000000-0000-0000-0000-0000000000a1");
    private static readonly Guid OtherAccountId = Guid.Parse("00000000-0000-0000-0000-0000000000a2");

    private static readonly Error NameTaken = new("Consumption.NameTaken", "The account already has a consumption object with this name.", ErrorType.Conflict);

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task A_new_name_stores_the_object_trimmed_and_returns_it()
    {
        using ConsumptionHost host = new();

        Result<ConsumptionObjectSummary> result = await host.Mediator.Send(new CreateConsumptionObjectCommand(AccountId, "  Home ", 11.5m), Token);

        ConsumptionObject stored = Assert.Single(host.Objects.Stored);
        Assert.Equal(
            (new ConsumptionObjectSummary(stored.Id, "Home", 11.5m), AccountId, 1),
            (result.Value, stored.AccountId, host.UnitOfWork.SaveCalls));
    }

    [Fact]
    public async Task A_name_the_account_has_in_other_letters_is_NameTaken_and_nothing_is_saved()
    {
        using ConsumptionHost host = new();
        host.Store(AccountId, "Šilas Namas", null);

        Result<ConsumptionObjectSummary> result = await host.Mediator.Send(new CreateConsumptionObjectCommand(AccountId, " ŠILAS namas", null), Token);

        Assert.Equal((NameTaken, 0, 1), (result.Error, host.UnitOfWork.SaveCalls, host.Objects.Stored.Count));
    }

    [Fact]
    public async Task A_name_only_another_account_has_is_stored()
    {
        using ConsumptionHost host = new();
        host.Store(OtherAccountId, "Home", null);

        Result<ConsumptionObjectSummary> result = await host.Mediator.Send(new CreateConsumptionObjectCommand(AccountId, "Home", null), Token);

        Assert.Equal((true, "Home|none"), (result.IsSuccess, host.StoredOf(AccountId)));
    }

    [Fact]
    public async Task A_name_stored_by_another_request_since_the_check_is_NameTaken_and_stores_nothing_more()
    {
        using ConsumptionHost host = new();
        host.UnitOfWork.FailWith = new UniqueConflictException();

        Result<ConsumptionObjectSummary> result = await host.Mediator.Send(new CreateConsumptionObjectCommand(AccountId, "Home", null), Token);

        Assert.Equal((NameTaken, 1, 0), (result.Error, host.UnitOfWork.SaveCalls, host.Objects.Stored.Count));
    }

    [Fact]
    public async Task An_invalid_request_is_a_validation_error_and_never_reaches_the_repository()
    {
        using ConsumptionHost host = new();

        Result<ConsumptionObjectSummary> result = await host.Mediator.Send(new CreateConsumptionObjectCommand(AccountId, " ", null), Token);

        Assert.Equal(
            ("Validation.Failed", "Name: 'Name' must not be empty.", 0),
            (result.Error.Code, string.Join(";", result.Error.FieldErrors!.Select(pair => $"{pair.Key}: {string.Join(",", pair.Value)}")), host.UnitOfWork.SaveCalls));
    }
}
