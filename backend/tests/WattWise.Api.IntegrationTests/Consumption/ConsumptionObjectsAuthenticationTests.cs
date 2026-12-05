using System.Net;

using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

/// <summary>
/// A call with no access token is refused by the authentication middleware, not by a handler: only the middleware's challenge
/// carries <c>WWW-Authenticate: Bearer</c>, so the header also proves no handler ran.
/// </summary>
public class ConsumptionObjectsAuthenticationTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static async Task<string> ChallengeOfAsync(HttpResponseMessage response)
    {
        await ProblemDetailsAssertions.AssertProblemAsync(response, HttpStatusCode.Unauthorized, "General.Unauthorized", Token);
        return string.Join(", ", response.Headers.WwwAuthenticate.Select(challenge => challenge.ToString()));
    }

    [Fact]
    public async Task Listing_with_no_token_is_a_401_challenging_for_Bearer()
    {
        using HttpResponseMessage response = await ConsumptionApi.ListAsync(fixture, null);

        Assert.Equal("Bearer", await ChallengeOfAsync(response));
    }

    [Fact]
    public async Task Creating_with_no_token_is_a_401_challenging_for_Bearer()
    {
        using HttpResponseMessage response = await ConsumptionApi.CreateAsync(fixture, null, """{"name":"Home"}""");

        Assert.Equal("Bearer", await ChallengeOfAsync(response));
    }

    [Fact]
    public async Task Updating_with_no_token_is_a_401_challenging_for_Bearer()
    {
        using HttpResponseMessage response = await ConsumptionApi.UpdateAsync(fixture, null, Guid.NewGuid(), """{"name":"Home"}""");

        Assert.Equal("Bearer", await ChallengeOfAsync(response));
    }

    [Fact]
    public async Task Deleting_with_no_token_is_a_401_challenging_for_Bearer()
    {
        using HttpResponseMessage response = await ConsumptionApi.DeleteAsync(fixture, null, Guid.NewGuid());

        Assert.Equal("Bearer", await ChallengeOfAsync(response));
    }
}
