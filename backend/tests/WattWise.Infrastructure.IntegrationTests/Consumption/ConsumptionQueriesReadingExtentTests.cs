using Microsoft.Extensions.DependencyInjection;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;
using WattWise.Infrastructure.IntegrationTests.Accounts;

using static WattWise.Infrastructure.IntegrationTests.Consumption.ReadingsTestSupport;

namespace WattWise.Infrastructure.IntegrationTests.Consumption;

public class ConsumptionQueriesReadingExtentTests(DatabaseFixture fixture) : IClassFixture<DatabaseFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static async Task<string> ExtentAsync(ServiceProvider provider, Guid objectId, EnergyType energyType)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        ReadingExtent extent = await scope.ServiceProvider.GetRequiredService<IConsumptionQueries>().GetReadingExtentAsync(objectId, energyType, Token);
        return $"{extent.FirstStartUtc?.ToString() ?? "null"}|{extent.LastStartUtc?.ToString() ?? "null"}";
    }

    [Fact]
    public async Task With_no_readings_both_ends_are_null_even_when_the_other_energy_type_or_object_has_some()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (Guid accountId, Guid objectId) = await SeedObjectAsync(provider);
        Guid otherObject = await SeedObjectOfAsync(provider, accountId);
        await ReplaceAsync(provider, objectId, EnergyType.PMinus, [], Quarter(objectId, 1, 0, 1m, EnergyType.PMinus));
        await ReplaceAsync(provider, otherObject, EnergyType.PPlus, [], Quarter(otherObject, 1, 0, 1m));

        Assert.Equal("null|null", await ExtentAsync(provider, objectId, EnergyType.PPlus));
    }

    [Fact]
    public async Task With_one_reading_both_ends_are_its_start()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Quarter(objectId, 1, 15, 1m));

        Assert.Equal("2026-01-01T01:15:00Z|2026-01-01T01:15:00Z", await ExtentAsync(provider, objectId, EnergyType.PPlus));
    }

    [Fact]
    public async Task With_many_readings_it_is_the_earliest_and_latest_start_of_that_energy_type_only()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Quarter(objectId, 5, 0, 1m), Quarter(objectId, 2, 30, 1m), Hour(objectId, 9, 1m));
        await ReplaceAsync(provider, objectId, EnergyType.PMinus, [], Quarter(objectId, 0, 0, 1m, EnergyType.PMinus), Quarter(objectId, 23, 0, 1m, EnergyType.PMinus));

        Assert.Equal(
            ("2026-01-01T02:30:00Z|2026-01-01T09:00:00Z", "2026-01-01T00:00:00Z|2026-01-01T23:00:00Z"),
            (await ExtentAsync(provider, objectId, EnergyType.PPlus), await ExtentAsync(provider, objectId, EnergyType.PMinus)));
    }
}
