using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

using WattWise.Application;
using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;
using WattWise.Infrastructure.IntegrationTests.Accounts;
using WattWise.Infrastructure.Persistence;

using static WattWise.Infrastructure.IntegrationTests.Consumption.ReadingsTestSupport;

namespace WattWise.Infrastructure.IntegrationTests.Consumption;

/// <summary>
/// <c>GetForUpdateAsync</c> takes a row lock, so the concurrent test needs a database clone of its own: it counts waiting
/// sessions in <c>pg_stat_activity</c> for the clone.
/// </summary>
public class ConsumptionObjectLockTests(DatabaseFixture fixture) : IClassFixture<DatabaseFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task GetForUpdateAsync_returns_the_accounts_own_object_tracked_so_a_change_to_it_is_saved()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (Guid accountId, Guid objectId) = await SeedObjectAsync(provider);
        await using (AsyncServiceScope scope = provider.CreateAsyncScope())
        {
            ConsumptionObject? locked = await scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>().GetForUpdateAsync(accountId, objectId, Token);
            locked!.SetPermittedPower(7.5m);
            await scope.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(Token);
        }

        await using AsyncServiceScope check = provider.CreateAsyncScope();
        ConsumptionObject? stored = await check.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>().GetAsync(accountId, objectId, Token);
        Assert.Equal(7.5m, stored?.PermittedPowerKw);
    }

    [Fact]
    public async Task GetForUpdateAsync_returns_null_for_another_accounts_object_and_for_an_unknown_id()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (_, Guid objectId) = await SeedObjectAsync(provider);
        Guid other = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        IConsumptionObjectRepository repository = scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>();

        ConsumptionObject? foreign = await repository.GetForUpdateAsync(other, objectId, Token);
        ConsumptionObject? unknown = await repository.GetForUpdateAsync(other, Guid.NewGuid(), Token);

        Assert.Equal((true, true), (foreign is null, unknown is null));
    }

    [Fact]
    public async Task A_second_transaction_asking_for_the_same_lock_waits_until_the_first_commits_and_then_sees_its_change()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (Guid accountId, Guid objectId) = await SeedObjectAsync(provider);
        TaskCompletionSource locked = new(TaskCreationOptions.RunContinuationsAsynchronously);
        TaskCompletionSource release = new(TaskCreationOptions.RunContinuationsAsynchronously);

        Task first = Task.Run(
            async () =>
            {
                await using AsyncServiceScope scope = provider.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<ITransactionRunner>().ExecuteAsync<int>(
                    async token =>
                    {
                        ConsumptionObject held = (await scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>().GetForUpdateAsync(accountId, objectId, token))!;
                        locked.SetResult();
                        await release.Task.WaitAsync(TimeSpan.FromSeconds(30), token);
                        held.SetPermittedPower(9m);
                        await scope.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(token);
                        return 1;
                    },
                    Token);
            },
            Token);
        await locked.Task.WaitAsync(TimeSpan.FromSeconds(30), Token);

        Task<decimal?> second = Task.Run(
            async () =>
            {
                await using AsyncServiceScope scope = provider.CreateAsyncScope();
                decimal? seen = null;
                await scope.ServiceProvider.GetRequiredService<ITransactionRunner>().ExecuteAsync<int>(
                    async token =>
                    {
                        seen = (await scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>().GetForUpdateAsync(accountId, objectId, token))!.PermittedPowerKw;
                        return 1;
                    },
                    Token);
                return seen;
            },
            Token);

        await using (AsyncServiceScope probe = provider.CreateAsyncScope())
        {
            AppDbContext db = probe.ServiceProvider.GetRequiredService<AppDbContext>();
            await Poll.UntilAsync(
                async () => await db.Database
                    .SqlQuery<string>($"""SELECT 'waiting' AS "Value" FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' LIMIT 1""")
                    .FirstOrDefaultAsync(Token),
                "the second transaction waiting for the object's row lock",
                Token,
                TimeSpan.FromSeconds(30));
        }

        bool waitedForTheFirst = !second.IsCompleted;
        release.SetResult();
        await first;

        Assert.Equal((true, 9m), (waitedForTheFirst, await second));
    }

    [Fact]
    public async Task An_object_deleted_while_a_second_transaction_waits_for_its_lock_is_null_for_that_transaction()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        (Guid accountId, Guid objectId) = await SeedObjectAsync(provider);
        TaskCompletionSource deleting = new(TaskCreationOptions.RunContinuationsAsynchronously);
        TaskCompletionSource release = new(TaskCreationOptions.RunContinuationsAsynchronously);

        Task first = Task.Run(
            async () =>
            {
                await using AsyncServiceScope scope = provider.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<ITransactionRunner>().ExecuteAsync<int>(
                    async token =>
                    {
                        IConsumptionObjectRepository repository = scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>();
                        repository.Remove((await repository.GetAsync(accountId, objectId, token))!);
                        await scope.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(token);
                        deleting.SetResult();
                        await release.Task.WaitAsync(TimeSpan.FromSeconds(30), token);
                        return 1;
                    },
                    Token);
            },
            Token);
        await deleting.Task.WaitAsync(TimeSpan.FromSeconds(30), Token);

        Task<bool> second = Task.Run(
            async () =>
            {
                await using AsyncServiceScope scope = provider.CreateAsyncScope();
                bool found = true;
                await scope.ServiceProvider.GetRequiredService<ITransactionRunner>().ExecuteAsync<int>(
                    async token =>
                    {
                        found = await scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>().GetForUpdateAsync(accountId, objectId, token) is not null;
                        return 1;
                    },
                    Token);
                return found;
            },
            Token);

        await using (AsyncServiceScope probe = provider.CreateAsyncScope())
        {
            AppDbContext db = probe.ServiceProvider.GetRequiredService<AppDbContext>();
            await Poll.UntilAsync(
                async () => await db.Database
                    .SqlQuery<string>($"""SELECT 'waiting' AS "Value" FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' LIMIT 1""")
                    .FirstOrDefaultAsync(Token),
                "the second transaction waiting for the row the first one deleted",
                Token,
                TimeSpan.FromSeconds(30));
        }

        release.SetResult();
        await first;

        Assert.False(await second);
    }
}
