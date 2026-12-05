using System.Net;

using Microsoft.Extensions.DependencyInjection;

using WattWise.Api.IntegrationTests.Accounts;
using WattWise.Application.Consumption;

namespace WattWise.Api.IntegrationTests.Consumption;

public class ConsumptionImportAtomicityTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task A_failure_while_writing_the_second_series_rolls_back_the_first_series_and_the_permitted_power()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer, "5");
        int[] replaceCalls = [0];
        using HttpClient client = fixture.CreateClientWith(services =>
        {
            ServiceDescriptor original = services.Single(descriptor => descriptor.ServiceType == typeof(IReadingRepository));
            services.Remove(original);
            services.AddScoped<IReadingRepository>(provider =>
                new FailingSecondReplaceReadings((IReadingRepository)ActivatorUtilities.CreateInstance(provider, original.ImplementationType!), replaceCalls));
        });
        client.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", bearer);
        using StringContent content = new(
            ImportApi.Body([ImportApi.Series("P+", 60, "2026-01-01T00:00:00Z", "1,2"), ImportApi.Series("P-", 60, "2026-01-01T00:00:00Z", "3")], power: "7.5"),
            System.Text.Encoding.UTF8,
            "application/json");

        using HttpResponseMessage response = await client.PostAsync($"{ConsumptionApi.Path}/{id}/imports", content, Token);

        Assert.Equal(
            (HttpStatusCode.InternalServerError, 2, string.Empty, "5"),
            (response.StatusCode, replaceCalls[0], await ImportApi.RowsAsync(fixture, id), await ImportApi.PowerAsync(fixture, id)));
    }
}
