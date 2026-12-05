using Microsoft.Extensions.DependencyInjection;

using WattWise.Application;
using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;
using WattWise.Infrastructure.IntegrationTests.Accounts;
using WattWise.Infrastructure.Persistence;

namespace WattWise.Infrastructure.IntegrationTests.Consumption;

/// <summary>
/// Two requests at once, as the handlers' race mappings meet them. The barrier holds each save until both scopes have loaded or
/// staged their change, so exactly one can win. An update racing a delete is not tested: the update has no concurrency token, so
/// whether it conflicts depends on which statement PostgreSQL runs first.
/// </summary>
public class ConsumptionObjectConcurrencyTests(DatabaseFixture fixture) : IClassFixture<DatabaseFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static async Task<string> DeleteAsync(ServiceProvider provider, Guid accountId, Guid id)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        IConsumptionObjectRepository repository = scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>();
        repository.Remove((await repository.GetAsync(accountId, id, Token))!);
        try
        {
            await scope.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(Token);
            return "Saved";
        }
        catch (ConcurrencyConflictException)
        {
            return "Conflict";
        }
    }

    private static async Task<string> CreateAsync(ServiceProvider provider, Guid accountId, string name)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>().Add(ConsumptionObject.Create(accountId, name, null));
        try
        {
            await scope.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(Token);
            return "Saved";
        }
        catch (UniqueConflictException)
        {
            return "UniqueConflict";
        }
    }

    [Fact]
    public async Task Two_deletes_of_the_same_object_at_once_let_one_win_and_the_other_get_a_ConcurrencyConflict()
    {
        SaveChangesBarrier barrier = new();
        await using ServiceProvider provider = fixture.BuildAccountServices(
            configure: services => services.AddDbContext<AppDbContext>(options => options.AddInterceptors(barrier)));
        Guid accountId = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        ConsumptionObject seeded = ConsumptionObject.Create(accountId, "Home", null);
        await using (AsyncServiceScope seed = provider.CreateAsyncScope())
        {
            seed.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>().Add(seeded);
            await seed.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(Token);
        }

        barrier.Arm(2);
        string[] outcomes = await Task.WhenAll(DeleteAsync(provider, accountId, seeded.Id), DeleteAsync(provider, accountId, seeded.Id));

        Assert.Equal("Conflict,Saved", string.Join(",", outcomes.Order()));
    }

    [Fact]
    public async Task Two_creations_of_the_same_name_in_other_letters_at_once_store_one_row_and_the_loser_gets_a_UniqueConflict()
    {
        SaveChangesBarrier barrier = new();
        await using ServiceProvider provider = fixture.BuildAccountServices(
            configure: services => services.AddDbContext<AppDbContext>(options => options.AddInterceptors(barrier)));
        Guid accountId = await AccountsTestSupport.SaveAccountAsync(provider, Token);

        barrier.Arm(2);
        string[] outcomes = await Task.WhenAll(CreateAsync(provider, accountId, "Šilas"), CreateAsync(provider, accountId, "ŠILAS"));

        long rows = await AccountsTestSupport.CountAsync(
            provider, $"SELECT count(*) AS \"Value\" FROM app.consumption_objects WHERE account_id = {accountId}", Token);
        Assert.Equal(("Saved,UniqueConflict", 1L), (string.Join(",", outcomes.Order()), rows));
    }
}
