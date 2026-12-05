using Microsoft.Extensions.DependencyInjection;

using WattWise.Application;
using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;
using WattWise.Infrastructure.IntegrationTests.Accounts;

namespace WattWise.Infrastructure.IntegrationTests.Consumption;

public class ConsumptionQueriesTests(DatabaseFixture fixture) : IClassFixture<DatabaseFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    // An updated row is a new tuple at the end of the heap, so without an ORDER BY the list would show it last.
    [Fact]
    public async Task The_list_keeps_creation_order_after_the_first_object_is_updated()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        Guid accountId = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        ConsumptionObject first = ConsumptionObject.Create(accountId, "A", null);
        await SaveNewAsync(provider, first);
        await Task.Delay(5, Token);
        await SaveNewAsync(provider, ConsumptionObject.Create(accountId, "B", null));
        await using (AsyncServiceScope scope = provider.CreateAsyncScope())
        {
            IConsumptionObjectRepository repository = scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>();
            (await repository.GetAsync(accountId, first.Id, Token))!.Update("A renamed", 2m);
            await scope.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(Token);
        }

        await using AsyncServiceScope reading = provider.CreateAsyncScope();
        IReadOnlyList<ConsumptionObjectSummary> listed = await reading.ServiceProvider.GetRequiredService<IConsumptionQueries>().GetObjectsAsync(accountId, Token);

        Assert.Equal("A renamed,B", string.Join(",", listed.Select(item => item.Name)));
    }

    private static async Task SaveNewAsync(ServiceProvider provider, ConsumptionObject consumptionObject)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>().Add(consumptionObject);
        await scope.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(Token);
    }
}
