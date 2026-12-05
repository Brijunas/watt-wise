using Microsoft.Extensions.DependencyInjection;

using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;
using WattWise.Infrastructure.IntegrationTests.Accounts;

using static WattWise.Infrastructure.IntegrationTests.Consumption.ReadingsTestSupport;

namespace WattWise.Infrastructure.IntegrationTests.Consumption;

public class ReadingRepositoryDeleteRangeTests(DatabaseFixture fixture) : IClassFixture<DatabaseFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static async Task<int> DeleteRangeAsync(ServiceProvider provider, Guid objectId, EnergyType energyType, Instant from, Instant to)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<IReadingRepository>().DeleteRangeAsync(objectId, energyType, from, to, Token);
    }

    [Fact]
    public async Task It_deletes_from_the_start_inclusive_to_the_end_exclusive_and_counts_them()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await ReplaceAsync(
            provider, objectId, EnergyType.PPlus, [],
            Quarter(objectId, 0, 45, 1m), Quarter(objectId, 1, 0, 2m), Quarter(objectId, 1, 15, 3m), Quarter(objectId, 1, 30, 4m), Quarter(objectId, 1, 45, 5m));

        int deleted = await DeleteRangeAsync(provider, objectId, EnergyType.PPlus, At(1), At(1, 45));

        Assert.Equal(
            (3, "P+ 00:45 15 1.000 imported measured;P+ 01:45 15 5.000 imported measured"),
            (deleted, await RowsOfAsync(provider, objectId)));
    }

    [Fact]
    public async Task It_leaves_the_other_energy_type_and_the_other_object_and_answers_zero_for_an_empty_range()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (Guid accountId, Guid objectId) = await SeedObjectAsync(provider);
        Guid otherObject = await SeedObjectOfAsync(provider, accountId);
        await ReplaceAsync(provider, objectId, EnergyType.PMinus, [], Quarter(objectId, 1, 0, 2m, EnergyType.PMinus));
        await ReplaceAsync(provider, otherObject, EnergyType.PPlus, [], Quarter(otherObject, 1, 0, 3m));

        int deleted = await DeleteRangeAsync(provider, objectId, EnergyType.PPlus, At(0), At(2));

        Assert.Equal(
            (0, "P- 01:00 15 2.000 imported measured", "P+ 01:00 15 3.000 imported measured"),
            (deleted, await RowsOfAsync(provider, objectId), await RowsOfAsync(provider, otherObject)));
    }
}
