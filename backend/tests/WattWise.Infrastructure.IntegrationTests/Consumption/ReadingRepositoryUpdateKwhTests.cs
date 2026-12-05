using Microsoft.Extensions.DependencyInjection;

using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;
using WattWise.Infrastructure.IntegrationTests.Accounts;

using static WattWise.Infrastructure.IntegrationTests.Consumption.ReadingsTestSupport;

namespace WattWise.Infrastructure.IntegrationTests.Consumption;

public class ReadingRepositoryUpdateKwhTests(DatabaseFixture fixture) : IClassFixture<DatabaseFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static async Task<Reading?> UpdateAsync(ServiceProvider provider, Guid objectId, EnergyType energyType, Instant start, decimal kwh)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<IReadingRepository>().UpdateKwhAsync(objectId, energyType, start, kwh, Token);
    }

    [Fact]
    public async Task It_sets_the_kWh_and_makes_the_reading_manual_and_measured_keeping_its_resolution_and_returns_it()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Quarter(objectId, 0, 0, 1m, quality: ReadingQuality.Estimated), Hour(objectId, 1, 2m));

        Reading? updated = await UpdateAsync(provider, objectId, EnergyType.PPlus, At(1), 4.5m);

        Assert.Equal(
            (
                (At(1), 60, 4.5m, ReadingSource.Manual, ReadingQuality.Measured),
                "P+ 00:00 15 1.000 imported estimated;P+ 01:00 60 4.500 manual measured"),
            ((updated!.StartUtc, updated.DurationMinutes, updated.Kwh, updated.Source, updated.Quality), await RowsOfAsync(provider, objectId)));
    }

    [Fact]
    public async Task It_turns_an_estimated_reading_into_a_measured_one()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await ReplaceAsync(provider, objectId, EnergyType.PMinus, [], Quarter(objectId, 0, 15, 1m, EnergyType.PMinus, ReadingSource.Imported, ReadingQuality.Estimated));

        await UpdateAsync(provider, objectId, EnergyType.PMinus, At(0, 15), 0m);

        Assert.Equal("P- 00:15 15 0.000 manual measured", await RowsOfAsync(provider, objectId));
    }

    [Fact]
    public async Task A_start_with_no_reading_returns_null_and_changes_nothing_of_the_neighbours_other_energy_type_or_other_object()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (Guid accountId, Guid objectId) = await SeedObjectAsync(provider);
        Guid otherObject = await SeedObjectOfAsync(provider, accountId);
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Quarter(objectId, 0, 0, 1m), Quarter(objectId, 0, 30, 3m));
        await ReplaceAsync(provider, objectId, EnergyType.PMinus, [], Quarter(objectId, 0, 15, 5m, EnergyType.PMinus));
        await ReplaceAsync(provider, otherObject, EnergyType.PPlus, [], Quarter(otherObject, 0, 15, 7m));

        Reading? updated = await UpdateAsync(provider, objectId, EnergyType.PPlus, At(0, 15), 9m);

        Assert.Equal(
            (true, "P+ 00:00 15 1.000 imported measured;P+ 00:30 15 3.000 imported measured;P- 00:15 15 5.000 imported measured", "P+ 00:15 15 7.000 imported measured"),
            (updated is null, await RowsOfAsync(provider, objectId), await RowsOfAsync(provider, otherObject)));
    }

    [Fact]
    public async Task It_updates_only_the_reading_of_the_given_energy_type_at_a_start_both_types_share()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Quarter(objectId, 0, 0, 1m));
        await ReplaceAsync(provider, objectId, EnergyType.PMinus, [], Quarter(objectId, 0, 0, 2m, EnergyType.PMinus));

        await UpdateAsync(provider, objectId, EnergyType.PMinus, At(0), 8m);

        Assert.Equal("P+ 00:00 15 1.000 imported measured;P- 00:00 15 8.000 manual measured", await RowsOfAsync(provider, objectId));
    }
}
