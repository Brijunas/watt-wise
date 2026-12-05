using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

using Npgsql;

using WattWise.Application;
using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;
using WattWise.Infrastructure.IntegrationTests.Accounts;
using WattWise.Infrastructure.Persistence;

using static WattWise.Infrastructure.IntegrationTests.Consumption.ReadingsTestSupport;

namespace WattWise.Infrastructure.IntegrationTests.Consumption;

public class ReadingConfigurationTests(DatabaseFixture fixture) : IClassFixture<DatabaseFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>Inserts one row with the given column values as written, bypassing the domain's checks, and returns <c>SQLSTATE:constraint</c> or <c>ok</c>.</summary>
    private static async Task<string> InsertAsync(
        ServiceProvider provider, Guid objectId, string energyType, string startUtc, int duration, decimal kwh, string source = "imported", string quality = "measured")
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        AppDbContext db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        try
        {
            await db.Database.ExecuteSqlAsync($"""
                INSERT INTO app.readings (object_id, energy_type, start_utc, duration_minutes, kwh, source, quality)
                VALUES ({objectId}, {energyType}, {startUtc}::timestamptz, {duration}, {kwh}, {source}, {quality})
                """, Token);
            return "ok";
        }
        catch (DbUpdateException exception) when (exception.InnerException is PostgresException postgres)
        {
            return $"{postgres.SqlState}:{postgres.ConstraintName}";
        }
        catch (PostgresException postgres)
        {
            return $"{postgres.SqlState}:{postgres.ConstraintName}";
        }
    }

    [Theory]
    [InlineData("P+", "2026-01-01T00:00:00Z", 15, "0", "imported", "measured")]
    [InlineData("P-", "2026-01-01T01:00:00Z", 60, "999999999.999", "manual", "estimated")]
    public async Task A_row_inside_every_rule_is_accepted(string energyType, string start, int duration, string kwh, string source, string quality)
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);

        Assert.Equal("ok", await InsertAsync(provider, objectId, energyType, start, duration, decimal.Parse(kwh, System.Globalization.CultureInfo.InvariantCulture), source, quality));
    }

    [Theory]
    [InlineData("P+", "2026-01-01T00:00:00Z", 30, "1", "imported", "measured", "23514:ck_readings_duration")]
    [InlineData("P+", "2026-01-01T00:15:00Z", 60, "1", "imported", "measured", "23514:ck_readings_start_aligned")]
    [InlineData("P+", "2026-01-01T00:10:00Z", 15, "1", "imported", "measured", "23514:ck_readings_start_aligned")]
    [InlineData("P+", "2026-01-01T00:15:00.5Z", 15, "1", "imported", "measured", "23514:ck_readings_start_aligned")]
    [InlineData("P+", "2026-01-01T00:00:00Z", 15, "-0.001", "imported", "measured", "23514:ck_readings_kwh")]
    [InlineData("Q+", "2026-01-01T00:00:00Z", 15, "1", "imported", "measured", "23514:ck_readings_energy_type")]
    [InlineData("p+", "2026-01-01T00:00:00Z", 15, "1", "imported", "measured", "23514:ck_readings_energy_type")]
    [InlineData("P+", "2026-01-01T00:00:00Z", 15, "1", "robot", "measured", "23514:ck_readings_source")]
    [InlineData("P+", "2026-01-01T00:00:00Z", 15, "1", "imported", "guessed", "23514:ck_readings_quality")]
    [InlineData("P+", "2026-01-01T00:00:00Z", 15, "1000000000", "imported", "measured", "22003:")]
    public async Task A_row_that_breaks_a_rule_is_refused_by_the_named_constraint(
        string energyType, string start, int duration, string kwh, string source, string quality, string expected)
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);

        Assert.Equal(expected, await InsertAsync(provider, objectId, energyType, start, duration, decimal.Parse(kwh, System.Globalization.CultureInfo.InvariantCulture), source, quality));
    }

    [Fact]
    public async Task A_second_row_with_the_same_object_energy_type_and_start_breaks_the_primary_key()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await InsertAsync(provider, objectId, "P+", "2026-01-01T00:00:00Z", 15, 1m);

        Assert.Equal("23505:pk_readings", await InsertAsync(provider, objectId, "P+", "2026-01-01T00:00:00Z", 60, 2m));
    }

    [Fact]
    public async Task A_row_of_an_unknown_object_breaks_the_foreign_key()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();

        Assert.Equal("23503:fk_readings_consumption_objects_object_id", await InsertAsync(provider, Guid.NewGuid(), "P+", "2026-01-01T00:00:00Z", 15, 1m));
    }

    [Fact]
    public async Task Deleting_an_object_deletes_its_readings_and_only_its_own()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (Guid accountId, Guid objectId) = await SeedObjectAsync(provider);
        Guid kept = await SeedObjectOfAsync(provider, accountId);
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Quarter(objectId, 0, 0, 1m), Quarter(objectId, 0, 15, 1m));
        await ReplaceAsync(provider, kept, EnergyType.PPlus, [], Quarter(kept, 0, 0, 1m));
        await using (AsyncServiceScope scope = provider.CreateAsyncScope())
        {
            IConsumptionObjectRepository repository = scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>();
            repository.Remove((await repository.GetAsync(accountId, objectId, Token))!);
            await scope.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(Token);
        }

        Assert.Equal((0L, 1L), (await CountOfAsync(provider, objectId), await CountOfAsync(provider, kept)));
    }

    [Fact]
    public async Task Deleting_an_account_deletes_its_objects_readings()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (Guid accountId, Guid objectId) = await SeedObjectAsync(provider);
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Quarter(objectId, 0, 0, 1m));
        await using (AsyncServiceScope scope = provider.CreateAsyncScope())
        {
            await scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.ExecuteSqlAsync($"DELETE FROM app.accounts WHERE id = {accountId}", Token);
        }

        Assert.Equal(0L, await CountOfAsync(provider, objectId));
    }

    [Fact]
    public async Task The_kwh_column_keeps_three_decimals_exactly()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        await ReplaceAsync(provider, objectId, EnergyType.PPlus, [], Quarter(objectId, 0, 0, 0.001m), Quarter(objectId, 0, 15, 999999999.999m));

        Assert.Equal("P+ 00:00 15 0.001 imported measured;P+ 00:15 15 999999999.999 imported measured", await RowsOfAsync(provider, objectId));
    }
}
