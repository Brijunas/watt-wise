using WattWise.Application.Consumption;
using WattWise.Application.Results;

namespace WattWise.Application.Tests.Consumption;

public class ListConsumptionObjectsQueryTests
{
    private static readonly Guid AccountId = Guid.Parse("00000000-0000-0000-0000-0000000000a1");
    private static readonly Guid OtherAccountId = Guid.Parse("00000000-0000-0000-0000-0000000000a2");

    [Fact]
    public async Task The_summaries_the_port_gives_for_the_account_are_returned_in_its_order()
    {
        using ConsumptionHost host = new();
        ConsumptionObjectSummary first = new(Guid.Parse("00000000-0000-0000-0000-0000000000b1"), "Home", 5m);
        ConsumptionObjectSummary second = new(Guid.Parse("00000000-0000-0000-0000-0000000000b2"), "Cabin", null);
        host.Queries.ByAccount[AccountId] = [first, second];
        host.Queries.ByAccount[OtherAccountId] = [new ConsumptionObjectSummary(Guid.NewGuid(), "Other", null)];

        Result<IReadOnlyList<ConsumptionObjectSummary>> result = await host.Mediator.Send(
            new ListConsumptionObjectsQuery(AccountId), TestContext.Current.CancellationToken);

        Assert.Equal([first, second], result.Value);
    }
}
