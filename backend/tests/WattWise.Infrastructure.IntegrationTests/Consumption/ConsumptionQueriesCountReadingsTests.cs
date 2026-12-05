using Microsoft.Extensions.DependencyInjection;

using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;
using WattWise.Infrastructure.IntegrationTests.Accounts;

using static WattWise.Infrastructure.IntegrationTests.Consumption.ReadingsTestSupport;

namespace WattWise.Infrastructure.IntegrationTests.Consumption;

public class ConsumptionQueriesCountReadingsTests(DatabaseFixture fixture) : IClassFixture<DatabaseFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static async Task<int> CountAsync(ServiceProvider provider, Guid objectId, EnergyType energyType, Instant from, Instant to)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<IConsumptionQueries>().CountReadingsAsync(objectId, energyType, from, to, Token);
    }

    [Fact]
    public async Task It_counts_the_readings_from_inclusive_to_exclusive_of_that_energy_type_and_object()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (Guid accountId, Guid objectId) = await SeedObjectAsync(provider);
        Guid otherObject = await SeedObjectOfAsync(provider, accountId);
        await ReplaceAsync(
            provider, objectId, EnergyType.PPlus, [],
            Quarter(objectId, 0, 45, 1m), Quarter(objectId, 1, 0, 1m), Quarter(objectId, 1, 15, 1m), Quarter(objectId, 1, 30, 1m), Quarter(objectId, 1, 45, 1m));
        await ReplaceAsync(provider, objectId, EnergyType.PMinus, [], Quarter(objectId, 1, 0, 1m, EnergyType.PMinus));
        await ReplaceAsync(provider, otherObject, EnergyType.PPlus, [], Quarter(otherObject, 1, 0, 1m));

        Assert.Equal(
            (3, 1, 0),
            (
                await CountAsync(provider, objectId, EnergyType.PPlus, At(1), At(1, 45)),
                await CountAsync(provider, objectId, EnergyType.PMinus, At(0), At(5)),
                await CountAsync(provider, objectId, EnergyType.PPlus, At(2), At(3))));
    }
}
