using Microsoft.Extensions.DependencyInjection;

using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;
using WattWise.Infrastructure.IntegrationTests.Accounts;

using static WattWise.Infrastructure.IntegrationTests.Consumption.ReadingsTestSupport;

namespace WattWise.Infrastructure.IntegrationTests.Consumption;

public class ConsumptionQueriesReadingsPageTests(DatabaseFixture fixture) : IClassFixture<DatabaseFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static async Task<string> PageAsync(
        ServiceProvider provider, Guid objectId, EnergyType energyType, Instant from, Instant to, Instant? after, int limit)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        IReadOnlyList<ReadingSummary> page = await scope.ServiceProvider.GetRequiredService<IConsumptionQueries>()
            .GetReadingsPageAsync(objectId, energyType, from, to, after, limit, Token);
        return string.Join(",", page.Select(item => $"{item.StartUtc.InUtc().TimeOfDay:HH:mm}/{item.ResolutionMinutes}/{item.Kwh}/{item.Source}/{item.Quality}"));
    }

    private async Task<(ServiceProvider Provider, Guid ObjectId)> SeededAsync()
    {
        ServiceProvider provider = fixture.BuildAccountServices();
        (Guid accountId, Guid objectId) = await SeedObjectAsync(provider);
        Guid otherObject = await SeedObjectOfAsync(provider, accountId);
        await ReplaceAsync(
            provider, objectId, EnergyType.PPlus, [],
            Quarter(objectId, 0, 45, 1m),
            Quarter(objectId, 1, 0, 2m, source: ReadingSource.Manual),
            Quarter(objectId, 1, 15, 3m, quality: ReadingQuality.Estimated),
            Hour(objectId, 2, 4m),
            Quarter(objectId, 3, 0, 5m));
        await ReplaceAsync(provider, objectId, EnergyType.PMinus, [], Quarter(objectId, 1, 30, 9m, EnergyType.PMinus));
        await ReplaceAsync(provider, otherObject, EnergyType.PPlus, [], Quarter(otherObject, 1, 30, 8m));
        return (provider, objectId);
    }

    [Fact]
    public async Task It_returns_the_range_ascending_from_inclusive_to_exclusive_with_every_column_of_the_energy_type_and_object_only()
    {
        (ServiceProvider provider, Guid objectId) = await SeededAsync();
        await using ServiceProvider _ = provider;

        Assert.Equal(
            "01:00/15/2.000/Manual/Measured,01:15/15/3.000/Imported/Estimated,02:00/60/4.000/Imported/Measured",
            await PageAsync(provider, objectId, EnergyType.PPlus, At(1), At(3), null, 10));
    }

    [Fact]
    public async Task The_limit_cuts_the_page_after_that_many_readings()
    {
        (ServiceProvider provider, Guid objectId) = await SeededAsync();
        await using ServiceProvider _ = provider;

        Assert.Equal("00:45/15/1.000/Imported/Measured,01:00/15/2.000/Manual/Measured", await PageAsync(provider, objectId, EnergyType.PPlus, At(0), At(5), null, 2));
    }

    [Fact]
    public async Task After_a_cursor_the_page_starts_at_the_next_reading_and_never_repeats_the_cursor()
    {
        (ServiceProvider provider, Guid objectId) = await SeededAsync();
        await using ServiceProvider _ = provider;

        Assert.Equal(
            "01:15/15/3.000/Imported/Estimated,02:00/60/4.000/Imported/Measured",
            await PageAsync(provider, objectId, EnergyType.PPlus, At(0), At(5), At(1), 2));
    }

    [Fact]
    public async Task A_cursor_before_the_range_does_not_widen_the_range()
    {
        (ServiceProvider provider, Guid objectId) = await SeededAsync();
        await using ServiceProvider _ = provider;

        Assert.Equal("02:00/60/4.000/Imported/Measured", await PageAsync(provider, objectId, EnergyType.PPlus, At(2), At(3), At(0), 10));
    }

    [Fact]
    public async Task The_other_energy_type_is_listed_for_its_own_code()
    {
        (ServiceProvider provider, Guid objectId) = await SeededAsync();
        await using ServiceProvider _ = provider;

        Assert.Equal("01:30/15/9.000/Imported/Measured", await PageAsync(provider, objectId, EnergyType.PMinus, At(0), At(5), null, 10));
    }
}
