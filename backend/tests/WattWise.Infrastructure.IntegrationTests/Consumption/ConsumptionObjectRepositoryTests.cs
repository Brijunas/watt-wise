using Microsoft.Extensions.DependencyInjection;

using WattWise.Application;
using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;
using WattWise.Infrastructure.IntegrationTests.Accounts;

namespace WattWise.Infrastructure.IntegrationTests.Consumption;

public class ConsumptionObjectRepositoryTests(DatabaseFixture fixture) : IClassFixture<DatabaseFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static async Task<Guid> SeedAsync(ServiceProvider provider, Guid accountId, string name)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        ConsumptionObject created = ConsumptionObject.Create(accountId, name, 5m);
        scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>().Add(created);
        await scope.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(Token);
        return created.Id;
    }

    private static async Task<T> InNewScopeAsync<T>(ServiceProvider provider, Func<IConsumptionObjectRepository, Task<T>> action)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        return await action(scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>());
    }

    [Fact]
    public async Task GetAsync_returns_the_accounts_own_object_with_its_stored_values()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        Guid accountId = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        Guid id = await SeedAsync(provider, accountId, "Home");

        ConsumptionObject? found = await InNewScopeAsync(provider, repository => repository.GetAsync(accountId, id, Token));

        Assert.Equal($"{id}|{accountId}|Home|home|5", $"{found?.Id}|{found?.AccountId}|{found?.Name}|{found?.NormalizedName}|{found?.PermittedPowerKw}");
    }

    [Fact]
    public async Task GetAsync_returns_null_for_another_accounts_object()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        Guid owner = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        Guid other = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        Guid id = await SeedAsync(provider, owner, "Home");

        ConsumptionObject? found = await InNewScopeAsync(provider, repository => repository.GetAsync(other, id, Token));

        Assert.Null(found);
    }

    [Fact]
    public async Task GetAsync_returns_null_for_an_unknown_id()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        Guid accountId = await AccountsTestSupport.SaveAccountAsync(provider, Token);

        ConsumptionObject? found = await InNewScopeAsync(provider, repository => repository.GetAsync(accountId, Guid.NewGuid(), Token));

        Assert.Null(found);
    }

    [Fact]
    public async Task NameTakenAsync_is_true_for_the_normalized_name_the_account_has()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        Guid accountId = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        await SeedAsync(provider, accountId, "Šilas");

        bool taken = await InNewScopeAsync(provider, repository => repository.NameTakenAsync(accountId, "šilas", null, Token));

        Assert.True(taken);
    }

    [Fact]
    public async Task NameTakenAsync_is_false_for_a_name_only_another_account_has()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        Guid owner = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        Guid other = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        await SeedAsync(provider, owner, "Home");

        bool taken = await InNewScopeAsync(provider, repository => repository.NameTakenAsync(other, "home", null, Token));

        Assert.False(taken);
    }

    [Fact]
    public async Task NameTakenAsync_is_false_when_the_only_holder_is_the_excepted_object()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        Guid accountId = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        Guid id = await SeedAsync(provider, accountId, "Home");

        bool taken = await InNewScopeAsync(provider, repository => repository.NameTakenAsync(accountId, "home", id, Token));

        Assert.False(taken);
    }

    [Fact]
    public async Task NameTakenAsync_is_true_when_the_excepted_object_is_a_different_one()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        Guid accountId = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        await SeedAsync(provider, accountId, "Home");
        Guid cabin = await SeedAsync(provider, accountId, "Cabin");

        bool taken = await InNewScopeAsync(provider, repository => repository.NameTakenAsync(accountId, "home", cabin, Token));

        Assert.True(taken);
    }

    [Fact]
    public async Task Remove_then_save_deletes_the_row_and_only_that_one()
    {
        await using ServiceProvider provider = fixture.BuildAccountServices();
        Guid accountId = await AccountsTestSupport.SaveAccountAsync(provider, Token);
        Guid removed = await SeedAsync(provider, accountId, "Home");
        Guid kept = await SeedAsync(provider, accountId, "Cabin");
        await using (AsyncServiceScope scope = provider.CreateAsyncScope())
        {
            IConsumptionObjectRepository repository = scope.ServiceProvider.GetRequiredService<IConsumptionObjectRepository>();
            repository.Remove((await repository.GetAsync(accountId, removed, Token))!);
            await scope.ServiceProvider.GetRequiredService<IUnitOfWork>().SaveChangesAsync(Token);
        }

        ConsumptionObject? gone = await InNewScopeAsync(provider, repository => repository.GetAsync(accountId, removed, Token));
        ConsumptionObject? still = await InNewScopeAsync(provider, repository => repository.GetAsync(accountId, kept, Token));

        Assert.Equal((false, true), (gone is not null, still is not null));
    }
}
