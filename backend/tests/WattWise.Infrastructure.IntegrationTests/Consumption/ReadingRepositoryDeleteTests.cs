using Microsoft.Extensions.DependencyInjection;

using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;
using WattWise.Infrastructure.IntegrationTests.Accounts;

using static WattWise.Infrastructure.IntegrationTests.Consumption.ReadingsTestSupport;

namespace WattWise.Infrastructure.IntegrationTests.Consumption;

public class ReadingRepositoryDeleteTests(DatabaseFixture fixture) : IClassFixture<DatabaseFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static async Task<bool> DeleteAsync(ServiceProvider provider, Guid objectId, EnergyType energyType, Instant start)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<IReadingRepository>().DeleteAsync(objectId, energyType, start, Token);
    }

    [Fact]
    public async Task It_deletes_exactly_the_reading_at_the_start_of_that_energy_type_and_object_and_answers_true()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (Guid accountId, Guid objectId) = await SeedObjectAsync(provider);
        Guid otherObject = await SeedObjectOfAsync(provider, accountId);
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Quarter(objectId, 0, 0, 1m), Quarter(objectId, 0, 15, 2m), Quarter(objectId, 0, 30, 3m));
        await ReplaceAsync(provider, objectId, EnergyType.PMinus, [], Quarter(objectId, 0, 15, 5m, EnergyType.PMinus));
        await ReplaceAsync(provider, otherObject, EnergyType.PPlus, [], Quarter(otherObject, 0, 15, 7m));

        bool deleted = await DeleteAsync(provider, objectId, EnergyType.PPlus, At(0, 15));

        Assert.Equal(
            (true, "P+ 00:00 15 1.000 imported measured;P+ 00:30 15 3.000 imported measured;P- 00:15 15 5.000 imported measured", "P+ 00:15 15 7.000 imported measured"),
            (deleted, await RowsOfAsync(provider, objectId), await RowsOfAsync(provider, otherObject)));
    }

    [Fact]
    public async Task A_start_with_no_reading_answers_false_and_deletes_nothing()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Hour(objectId, 0, 1m));
        await ReplaceAsync(provider, objectId, EnergyType.PMinus, [], Quarter(objectId, 1, 0, 2m, EnergyType.PMinus));

        // 00:15 is inside the stored hour but is not its start; 01:00 holds only a P- reading.
        bool inside = await DeleteAsync(provider, objectId, EnergyType.PPlus, At(0, 15));
        bool otherType = await DeleteAsync(provider, objectId, EnergyType.PPlus, At(1));

        Assert.Equal(
            (false, false, "P+ 00:00 60 1.000 imported measured;P- 01:00 15 2.000 imported measured"),
            (inside, otherType, await RowsOfAsync(provider, objectId)));
    }
}
