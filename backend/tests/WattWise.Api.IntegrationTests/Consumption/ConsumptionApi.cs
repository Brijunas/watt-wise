using System.Text.Json;

using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

/// <summary>What the consumption endpoint tests share: a signed-in account, the four calls with raw JSON bodies and a plain-text view of the objects.</summary>
internal static class ConsumptionApi
{
    public const string Path = "/api/v1/consumption-objects";

    /// <summary>A new account that has signed in, and its access token.</summary>
    public static async Task<(Guid AccountId, string Bearer)> SignedInAccountAsync(AccountsApiFixture fixture)
    {
        SessionCredentials account = await SessionsApi.NewAccountAsync(fixture);
        SignedInSession session = await fixture.SignInAsync(account.Email, account.Password);
        return (account.Ids.AccountId, session.AccessToken);
    }

    /// <summary>A JSON body written as text, sent exactly as written (a number keeps its digits, a string stays quoted).</summary>
    public static JsonElement Json(string text) => JsonDocument.Parse(text).RootElement.Clone();

    public static Task<HttpResponseMessage> ListAsync(AccountsApiFixture fixture, string? bearer) =>
        fixture.SendAsync(HttpMethod.Get, Path, bearer: bearer);

    public static Task<HttpResponseMessage> CreateAsync(AccountsApiFixture fixture, string? bearer, string json) =>
        fixture.SendAsync(HttpMethod.Post, Path, bearer: bearer, body: Json(json));

    public static Task<HttpResponseMessage> UpdateAsync(AccountsApiFixture fixture, string? bearer, Guid id, string json) =>
        fixture.SendAsync(HttpMethod.Put, $"{Path}/{id}", bearer: bearer, body: Json(json));

    public static Task<HttpResponseMessage> DeleteAsync(AccountsApiFixture fixture, string? bearer, Guid id) =>
        fixture.SendAsync(HttpMethod.Delete, $"{Path}/{id}", bearer: bearer);

    /// <summary>Creates an object and returns its id; fails the test when the Api doesn't answer 201.</summary>
    public static async Task<Guid> CreatedIdAsync(AccountsApiFixture fixture, string bearer, string json)
    {
        using HttpResponseMessage response = await CreateAsync(fixture, bearer, json);
        Assert.Equal(System.Net.HttpStatusCode.Created, response.StatusCode);
        return IdOf(await ReadAsync(response));
    }

    public static async Task<JsonElement> ReadAsync(HttpResponseMessage response)
    {
        using JsonDocument body = JsonDocument.Parse(await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken));
        return body.RootElement.Clone();
    }

    public static Guid IdOf(JsonElement item) => item.GetProperty("id").GetGuid();

    /// <summary>An object as <c>name|permittedPowerKw</c>, the power as the JSON text (<c>null</c> when none).</summary>
    public static string Shown(JsonElement item) => $"{item.GetProperty("name").GetString()}|{item.GetProperty("permittedPowerKw").GetRawText()}";

    /// <summary>The listed objects, each as <see cref="Shown"/>, in the order listed and joined with a comma.</summary>
    public static async Task<string> ListedAsync(AccountsApiFixture fixture, string bearer)
    {
        using HttpResponseMessage response = await ListAsync(fixture, bearer);
        return string.Join(",", (await ReadAsync(response)).EnumerateArray().Select(Shown));
    }

    /// <summary>The stored row of an object as <c>account|name|normalized_name|power</c>, the power as text (<c>null</c> when none).</summary>
    public static Task<string> RowOfAsync(AccountsApiFixture fixture, Guid id) =>
        fixture.ScalarAsync($"""
            SELECT account_id || '|' || name || '|' || normalized_name || '|' || coalesce(permitted_power_kw::text, 'null') AS "Value"
            FROM app.consumption_objects WHERE id = {id}
            """);
}
