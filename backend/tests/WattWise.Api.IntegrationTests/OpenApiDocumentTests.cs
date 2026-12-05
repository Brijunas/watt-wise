using System.Net;

using Microsoft.OpenApi;
using Microsoft.OpenApi.Reader;

namespace WattWise.Api.IntegrationTests;

public class OpenApiDocumentTests(ApiHostFixture fixture) : IClassFixture<ApiHostFixture>
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task The_openapi_document_has_no_parse_errors()
    {
        ReadResult result = await LoadAsync();

        Assert.Empty(result.Diagnostic!.Errors);
    }

    [Fact]
    public async Task The_openapi_document_is_titled_Watt_Wise_API_version_v1()
    {
        OpenApiDocument document = (await LoadAsync()).Document!;

        // The version "v1" is characterization: backend/src/WattWise.Api/OpenApi/OpenApiServiceCollectionExtensions.cs:17
        Assert.Equal("Watt-Wise API v1", $"{document.Info.Title} {document.Info.Version}");
    }

    [Fact]
    public async Task The_openapi_document_lists_the_about_get_operation()
    {
        OpenApiDocument document = (await LoadAsync()).Document!;

        Assert.Equal(
            [HttpMethod.Get],
            document.Paths["/api/v1/about"].Operations!.Keys);
    }

    [Fact]
    public async Task The_openapi_document_defines_a_Bearer_JWT_security_scheme()
    {
        OpenApiDocument document = (await LoadAsync()).Document!;

        OpenApiSecurityScheme scheme = Assert.IsType<OpenApiSecurityScheme>(document.Components!.SecuritySchemes!["Bearer"]);
        Assert.Equal((SecuritySchemeType.Http, "bearer", "JWT"), (scheme.Type, scheme.Scheme, scheme.BearerFormat));
    }

    [Fact]
    public async Task The_change_password_operation_declares_its_responses_including_the_409_conflict()
    {
        OpenApiDocument document = (await LoadAsync()).Document!;

        Assert.Equal(
            "200,400,401,404,409,423",
            string.Join(',', document.Paths["/api/v1/auth/change-password"].Operations![HttpMethod.Post].Responses!.Keys.Order(StringComparer.Ordinal)));
    }

    [Fact]
    public async Task The_me_operation_requires_the_Bearer_scheme_and_sign_in_requires_nothing()
    {
        OpenApiDocument document = (await LoadAsync()).Document!;

        Assert.Equal(
            (1, 0),
            (document.Paths["/api/v1/me"].Operations![HttpMethod.Get].Security!.Count,
             document.Paths["/api/v1/auth/sign-in"].Operations![HttpMethod.Post].Security?.Count ?? 0));
    }

    [Fact]
    public async Task The_change_password_operation_requires_the_Bearer_scheme()
    {
        OpenApiDocument document = (await LoadAsync()).Document!;

        Assert.Equal(1, document.Paths["/api/v1/auth/change-password"].Operations![HttpMethod.Post].Security?.Count ?? 0);
    }

    [Theory]
    [InlineData("GET", "/api/v1/auth/sessions")]
    [InlineData("DELETE", "/api/v1/auth/sessions/{id}")]
    [InlineData("POST", "/api/v1/auth/sign-out-everywhere")]
    public async Task The_session_operations_require_the_Bearer_scheme(string method, string path)
    {
        OpenApiDocument document = (await LoadAsync()).Document!;

        Assert.Equal(1, document.Paths[path].Operations![new HttpMethod(method)].Security?.Count ?? 0);
    }

    [Theory]
    [InlineData("register")]
    [InlineData("resend-confirmation")]
    [InlineData("confirm-email")]
    [InlineData("sign-in")]
    [InlineData("refresh")]
    [InlineData("sign-out")]
    [InlineData("forgot-password")]
    [InlineData("reset-password")]
    public async Task The_anonymous_auth_operations_require_nothing(string operation)
    {
        OpenApiDocument document = (await LoadAsync()).Document!;

        Assert.Equal(0, document.Paths[$"/api/v1/auth/{operation}"].Operations![HttpMethod.Post].Security?.Count ?? 0);
    }

    [Fact]
    public async Task The_add_reading_operation_declares_both_the_200_and_the_201_answer()
    {
        OpenApiDocument document = (await LoadAsync()).Document!;

        Assert.Equal(
            "200,201,400,401,404,415",
            string.Join(',', document.Paths["/api/v1/consumption-objects/{id}/readings"].Operations![HttpMethod.Post].Responses!.Keys.Order(StringComparer.Ordinal)));
    }

    [Theory]
    [InlineData("GET", "/api/v1/consumption-objects/{id}/readings", "cursor:False:;energyType:True:P+,P-;from:True:;id:True:;to:True:")]
    [InlineData("DELETE", "/api/v1/consumption-objects/{id}/readings", "energyType:True:P+,P-;id:True:;startUtc:True:")]
    [InlineData("DELETE", "/api/v1/consumption-objects/{id}/readings/range", "energyType:True:P+,P-;from:True:;id:True:;to:True:")]
    public async Task The_readings_query_operations_have_their_parameters_required_and_energyType_as_a_P_plus_or_P_minus_enum(string method, string path, string expected)
    {
        OpenApiDocument document = (await LoadAsync()).Document!;

        IList<IOpenApiParameter> parameters = document.Paths[path].Operations![new HttpMethod(method)].Parameters!;

        Assert.Equal(
            expected,
            string.Join(
                ";",
                parameters.OrderBy(parameter => parameter.Name, StringComparer.Ordinal).Select(parameter =>
                    $"{parameter.Name}:{parameter.Required}:{string.Join(",", parameter.Schema?.Enum?.Select(value => value?.ToString()) ?? [])}")));
    }

    [Fact]
    public async Task Scalar_is_served_as_html_outside_production()
    {
        using HttpClient client = fixture.Factory.CreateClient();

        using HttpResponseMessage response = await client.GetAsync("/scalar", Token);

        Assert.Equal("200 text/html", $"{(int)response.StatusCode} {response.Content.Headers.ContentType?.MediaType}");
    }

    private async Task<ReadResult> LoadAsync()
    {
        using HttpClient client = fixture.Factory.CreateClient();
        using HttpResponseMessage response = await client.GetAsync("/openapi/v1.json", Token);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        await using Stream stream = await response.Content.ReadAsStreamAsync(Token);

        return await OpenApiDocument.LoadAsync(stream, "json", settings: null, Token);
    }
}
