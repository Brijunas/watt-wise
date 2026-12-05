using Microsoft.Extensions.DependencyInjection;

using NodaTime;

using WattWise.Application;
using WattWise.Application.Consumption;
using WattWise.Application.Results;
using WattWise.Domain.Consumption;
using WattWise.Infrastructure.IntegrationTests.Accounts;

using static WattWise.Infrastructure.IntegrationTests.Consumption.ReadingsTestSupport;

namespace WattWise.Infrastructure.IntegrationTests.Consumption;

public class ReadingRepositoryTests(DatabaseFixture fixture) : IClassFixture<DatabaseFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static async Task<string> OverlappingAsync(
        ServiceProvider provider, Guid objectId, EnergyType energyType, Instant from, Instant to)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        IReadOnlyList<Reading> found = await scope.ServiceProvider.GetRequiredService<IReadingRepository>()
            .GetOverlappingAsync(objectId, energyType, from, to, Token);
        return string.Join(",", found.Select(reading => $"{reading.StartUtc.InUtc().TimeOfDay:HH:mm}/{reading.DurationMinutes}"));
    }

    [Fact]
    public async Task ReplaceAsync_inserts_every_column_of_every_reading()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);

        await ReplaceAsync(
            provider,
            objectId,
            EnergyType.PMinus,
            [],
            Quarter(objectId, 0, 15, 1234567.891m, EnergyType.PMinus, ReadingSource.Manual, ReadingQuality.Estimated),
            Hour(objectId, 3, 0m, EnergyType.PMinus));

        Assert.Equal(
            "P- 00:15 15 1234567.891 manual estimated;P- 03:00 60 0.000 imported measured",
            await RowsOfAsync(provider, objectId));
    }

    [Fact]
    public async Task ReplaceAsync_deletes_only_the_given_starts_of_that_object_and_energy_type()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (Guid accountId, Guid objectId) = await SeedObjectAsync(provider);
        Guid otherObject = await SeedObjectOfAsync(provider, accountId);
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Quarter(objectId, 0, 0, 1m), Quarter(objectId, 0, 15, 2m), Quarter(objectId, 0, 30, 3m));
        await ReplaceAsync(provider, objectId, EnergyType.PMinus, [], Quarter(objectId, 0, 0, 4m, EnergyType.PMinus));
        await ReplaceAsync(provider, otherObject, EnergyType.PPlus, [], Quarter(otherObject, 0, 0, 5m));

        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [At(0), At(0, 30)]);

        Assert.Equal(
            ("P+ 00:15 15 2.000 imported measured;P- 00:00 15 4.000 imported measured", "P+ 00:00 15 5.000 imported measured"),
            (await RowsOfAsync(provider, objectId), await RowsOfAsync(provider, otherObject)));
    }

    [Fact]
    public async Task ReplaceAsync_deletes_before_it_inserts_so_quarters_can_take_the_key_of_the_hour_they_replace()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Hour(objectId, 0, 1m));

        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [At(0)], Quarter(objectId, 0, 0, 0.5m), Quarter(objectId, 0, 15, 0.5m));

        Assert.Equal("P+ 00:00 15 0.500 imported measured;P+ 00:15 15 0.500 imported measured", await RowsOfAsync(provider, objectId));
    }

    [Fact]
    public async Task ReplaceAsync_with_a_key_that_is_already_stored_fails_with_a_primary_key_violation_and_stores_none_of_the_batch()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Quarter(objectId, 0, 0, 1m));

        Npgsql.PostgresException exception = await Assert.ThrowsAsync<Npgsql.PostgresException>(
            () => ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Quarter(objectId, 0, 15, 2m), Quarter(objectId, 0, 0, 3m)));

        Assert.Equal(("23505", "P+ 00:00 15 1.000 imported measured"), (exception.SqlState, await RowsOfAsync(provider, objectId)));
    }

    [Fact]
    public async Task A_replace_inside_a_transaction_that_fails_is_rolled_back_deletes_and_inserts_alike()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Quarter(objectId, 0, 0, 1m));
        await using (AsyncServiceScope scope = provider.CreateAsyncScope())
        {
            await scope.ServiceProvider.GetRequiredService<ITransactionRunner>().ExecuteAsync<int>(
                async token =>
                {
                    await scope.ServiceProvider.GetRequiredService<IReadingRepository>().ReplaceAsync(
                        objectId, EnergyType.PPlus, [At(0)], [Quarter(objectId, 0, 0, 9m), Quarter(objectId, 0, 15, 9m)], token);
                    return Error.BadRequest("Test.Failed", "Failed on purpose.");
                },
                Token);
        }

        Assert.Equal("P+ 00:00 15 1.000 imported measured", await RowsOfAsync(provider, objectId));
    }

    [Fact]
    public async Task A_replace_inside_a_transaction_that_succeeds_is_kept()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await using (AsyncServiceScope scope = provider.CreateAsyncScope())
        {
            await scope.ServiceProvider.GetRequiredService<ITransactionRunner>().ExecuteAsync<int>(
                async token =>
                {
                    await scope.ServiceProvider.GetRequiredService<IReadingRepository>().ReplaceAsync(
                        objectId, EnergyType.PPlus, [], [Quarter(objectId, 0, 0, 9m)], token);
                    return 1;
                },
                Token);
        }

        Assert.Equal("P+ 00:00 15 9.000 imported measured", await RowsOfAsync(provider, objectId));
    }

    [Fact]
    public async Task GetOverlappingAsync_returns_the_readings_that_start_before_the_end_and_end_after_the_start_in_time_order()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await ReplaceAsync(
            provider,
            objectId,
            EnergyType.PPlus,
            [],
            Hour(objectId, 8, 1m),
            Hour(objectId, 9, 1m),
            Quarter(objectId, 9, 45, 1m),
            Quarter(objectId, 10, 45, 1m),
            Quarter(objectId, 10, 0, 1m),
            Hour(objectId, 11, 1m),
            Quarter(objectId, 11, 15, 1m));

        // 08:00 and 09:00 hours and the 09:45 quarter end at or before 10:00; the 11:00 hour starts at the end of the span.
        Assert.Equal("10:00/15,10:45/15", await OverlappingAsync(provider, objectId, EnergyType.PPlus, At(10), At(11)));
    }

    [Fact]
    public async Task GetOverlappingAsync_includes_an_hour_that_starts_before_the_span_and_reaches_into_it()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Hour(objectId, 9, 1m), Hour(objectId, 10, 1m));

        Assert.Equal("10:00/60", await OverlappingAsync(provider, objectId, EnergyType.PPlus, At(10, 15), At(11)));
    }

    [Fact]
    public async Task GetOverlappingAsync_returns_nothing_of_another_energy_type_or_another_object()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (Guid accountId, Guid objectId) = await SeedObjectAsync(provider);
        Guid otherObject = await SeedObjectOfAsync(provider, accountId);
        await ReplaceAsync(provider, objectId, EnergyType.PMinus, [], Quarter(objectId, 10, 0, 1m, EnergyType.PMinus));
        await ReplaceAsync(provider, otherObject, EnergyType.PPlus, [], Quarter(otherObject, 10, 0, 1m));
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Quarter(objectId, 10, 15, 1m));

        Assert.Equal("10:15/15", await OverlappingAsync(provider, objectId, EnergyType.PPlus, At(10), At(11)));
    }

    [Fact]
    public async Task GetOverlappingAsync_returns_readings_that_are_not_tracked()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Quarter(objectId, 10, 0, 1m));
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<IReadingRepository>().GetOverlappingAsync(objectId, EnergyType.PPlus, At(10), At(11), Token);

        Assert.Empty(scope.ServiceProvider.GetRequiredService<WattWise.Infrastructure.Persistence.AppDbContext>().ChangeTracker.Entries());
    }

    [Fact]
    public async Task GetOverlappingAsync_reads_back_every_column()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await ReplaceAsync(
            provider, objectId, EnergyType.PMinus, [], Quarter(objectId, 10, 0, 12.345m, EnergyType.PMinus, ReadingSource.Manual, ReadingQuality.Estimated));
        await using AsyncServiceScope scope = provider.CreateAsyncScope();

        IReadOnlyList<Reading> found = await scope.ServiceProvider.GetRequiredService<IReadingRepository>()
            .GetOverlappingAsync(objectId, EnergyType.PMinus, At(10), At(11), Token);

        Reading reading = Assert.Single(found);
        Assert.Equal(
            $"{objectId}|PMinus|2026-01-01T10:00:00Z|15|12.345|Manual|Estimated",
            $"{reading.ObjectId}|{reading.EnergyType}|{reading.StartUtc.ToString("uuuu-MM-dd'T'HH:mm:ss'Z'", null)}|{reading.DurationMinutes}|{reading.Kwh}|{reading.Source}|{reading.Quality}");
    }
}
