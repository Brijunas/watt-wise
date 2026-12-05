using System.Text.Json;

namespace WattWise.Api.Json;

/// <summary>Reads a request body under <see cref="ReadingJsonOptions"/>.</summary>
internal static class ReadingBody
{
    /// <summary>
    /// The body, or <c>null</c> when it breaks the strict settings or is <c>null</c>. The exception's text is never kept: it can
    /// name a path or a value of the body.
    /// </summary>
    public static async Task<T?> ReadAsync<T>(HttpRequest request, CancellationToken cancellationToken)
        where T : class
    {
        try
        {
            return await JsonSerializer.DeserializeAsync<T>(request.Body, ReadingJsonOptions.Instance, cancellationToken);
        }
        catch (JsonException)
        {
            return null;
        }
    }
}
