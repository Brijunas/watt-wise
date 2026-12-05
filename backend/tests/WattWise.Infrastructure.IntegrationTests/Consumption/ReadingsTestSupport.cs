using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

using NodaTime;

using WattWise.Application;
using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;
using WattWise.Infrastructure.IntegrationTests.Accounts;
using WattWise.Infrastructure.Persistence;

namespace WattWise.Infrastructure.IntegrationTests.Consumption;

/// <summary>What the readings tests share: an account with an object, readings made at a time of day on 2026-01-01, and the stored rows as text.</summary>
internal static class ReadingsTestSupport
{
    private static readonly Instant Midnight = Instant.FromUtc(2026, 1, 1, 0, 0);

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public static Instant At(int hour, int minute = 0) => Midnight + Duration.FromMinutes(hour * 60 + minute);

    public static Reading Quarter(Guid objectId, int hour, int minute, decimal kwh, EnergyType energyType = EnergyType.PPlus, ReadingSource source = ReadingSource.Imported, ReadingQuality quality = ReadingQuality.Measured) =>
        Reading.Create(objectId, energyType, At(hour, minute), 15, kwh, source, quality);

    public static Reading Hour(Guid objectId, int hour, decimal kwh, EnergyType energyType = EnergyType.PPlus) =>
        Reading.Create(objectId, energyType, At(hour), 60, kwh, ReadingSource.Imported, ReadingQuality.Measured);

    /// <summary>Saves an object of a new account and returns the account's and the object's ids.</summary>
    public static async Task<(Guid AccountId, Guid ObjectId)> SeedObjectAsync(ServiceProvider provider)
    {
        Guid accountId = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        return (accountId, await SeedObjectOfAsync(provider, accountId));
    }

    public static async Task<Guid> SeedObjectOfAsync(ServiceProvider provider, Guid accountId)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        ConsumptionObject created = ConsumptionObject.Create(accountId, AccountsTestSupport.UniqueName("obj"), null);
        scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>().Add(created);
        await scope.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(Token);
        return created.Id;
    }

    /// <summary>Replaces in a scope of its own, outside any transaction.</summary>
    public static async Task ReplaceAsync(
        ServiceProvider provider, Guid objectId, EnergyType energyType, Instant[] deleteStarts, params Reading[] inserts)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<IReadingRepository>().ReplaceAsync(objectId, energyType, deleteStarts, inserts, Token);
    }

    /// <summary>The object's stored readings as <c>P+ HH:mm 15 1.500 imported measured</c>, ordered by type then start, joined with a semicolon.</summary>
    public static async Task<string> RowsOfAsync(ServiceProvider provider, Guid objectId)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        AppDbContext db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        string[] rows = await db.Database.SqlQuery<string>($"""
            SELECT energy_type || ' ' || to_char(start_utc AT TIME ZONE 'UTC', 'HH24:MI') || ' ' || duration_minutes || ' ' || kwh::text || ' ' || source || ' ' || quality AS "Value"
            FROM app.readings WHERE object_id = {objectId} ORDER BY energy_type, start_utc
            """).ToArrayAsync(Token);
        return string.Join(";", rows);
    }

    public static Task<long> CountOfAsync(ServiceProvider provider, Guid objectId) =>
        AccountsTestSupport.CountAsync(provider, $"""SELECT count(*) AS "Value" FROM app.readings WHERE object_id = {objectId}""", Token);
}
