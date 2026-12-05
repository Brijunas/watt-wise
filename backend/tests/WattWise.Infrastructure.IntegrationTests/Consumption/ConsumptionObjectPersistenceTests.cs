using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

using WattWise.Application;
using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;
using WattWise.Infrastructure.IntegrationTests.Accounts;
using WattWise.Infrastructure.Persistence;

namespace WattWise.Infrastructure.IntegrationTests.Consumption;

public class ConsumptionObjectPersistenceTests(DatabaseFixture fixture) : IClassFixture<DatabaseFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static async Task SaveAsync(ServiceProvider provider, Guid accountId, string name, decimal? power)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>().Add(ConsumptionObject.Create(accountId, name, power));
        await scope.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(Token);
    }

    private static Task<long> CountOfAsync(ServiceProvider provider, Guid accountId) =>
        AccountsTestSupport.CountAsync(
            provider, $"SELECT count(*) AS \"Value\" FROM app.consumption_objects WHERE account_id = {accountId}", Token);

    [Fact]
    public async Task A_name_the_account_has_in_other_letters_breaks_the_unique_index_and_is_reported_as_a_UniqueConflict()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        Guid accountId = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        await SaveAsync(provider, accountId, "Šilas namas", null);
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>().Add(ConsumptionObject.Create(accountId, "ŠILAS NAMAS", null));

        UniqueConflictException exception = await Assert.ThrowsAsync<UniqueConflictException>(
            () => scope.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(Token));

        Assert.Equal("23505:ix_consumption_objects_account_id_normalized_name", AccountsTestSupport.ViolationOf(exception.InnerException));
    }

    [Fact]
    public async Task A_unique_conflict_leaves_the_change_tracker_empty()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        Guid accountId = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        await SaveAsync(provider, accountId, "Home", null);
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>().Add(ConsumptionObject.Create(accountId, "home", null));
        await Assert.ThrowsAsync<UniqueConflictException>(() => scope.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(Token));

        int tracked = scope.ServiceProvider.GetRequiredService<AppDbContext>().ChangeTracker.Entries().Count();

        Assert.Equal(0, tracked);
    }

    // security.md "Nothing echoed or logged": Npgsql's "Include Error Detail" would put the key, which holds the name, in the exception.
    [Fact]
    public async Task A_unique_conflict_carries_no_part_of_the_submitted_name_anywhere_in_its_exception_chain()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        Guid accountId = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        string secret = Guid.NewGuid().ToString("N");
        await SaveAsync(provider, accountId, $"Name {secret}", null);

        UniqueConflictException exception = await Assert.ThrowsAsync<UniqueConflictException>(
            () => SaveAsync(provider, accountId, $"NAME {secret}", null));

        Assert.DoesNotContain(secret, exception.ToString(), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Two_accounts_can_use_the_same_name()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        Guid first = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        Guid second = await AccountsTestSupport.SaveAccountAsync(provider, Token);

        await SaveAsync(provider, first, "Home", null);
        await SaveAsync(provider, second, "Home", null);

        Assert.Equal((1L, 1L), (await CountOfAsync(provider, first), await CountOfAsync(provider, second)));
    }

    [Fact]
    public async Task A_power_keeps_its_digits_and_no_power_stays_null_when_read_back()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        Guid accountId = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        await SaveAsync(provider, accountId, "Big", 123456789012345678.123m);
        await SaveAsync(provider, accountId, "None", null);
        await using AsyncServiceScope scope = provider.CreateAsyncScope();

        IReadOnlyList<ConsumptionObjectSummary> objects = await scope.ServiceProvider.GetRequiredService<IConsumptionQueries>().GetObjectsAsync(accountId, Token);

        Assert.Equal(
            "Big|123456789012345678.123,None|none",
            string.Join(",", objects.Select(item => $"{item.Name}|{item.PermittedPowerKw?.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? "none"}")));
    }

    [Fact]
    public async Task Deleting_an_account_deletes_its_consumption_objects_and_only_those()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        Guid deleted = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        Guid kept = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        await SaveAsync(provider, deleted, "Home", null);
        await SaveAsync(provider, deleted, "Cabin", null);
        await SaveAsync(provider, kept, "Home", null);
        await using (AsyncServiceScope scope = provider.CreateAsyncScope())
        {
            AppDbContext db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Accounts.Remove(await db.Accounts.SingleAsync(account => account.Id == deleted, Token));
            await db.SaveChangesAsync(Token);
        }

        Assert.Equal((0L, 1L), (await CountOfAsync(provider, deleted), await CountOfAsync(provider, kept)));
    }

    [Fact]
    public async Task An_object_cannot_belong_to_an_account_that_does_not_exist()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();

        DbUpdateException exception = await Assert.ThrowsAsync<DbUpdateException>(() => SaveAsync(provider, Guid.NewGuid(), "Home", null));

        Assert.Equal("23503", Assert.IsType<Npgsql.PostgresException>(exception.InnerException).SqlState);
    }
}
