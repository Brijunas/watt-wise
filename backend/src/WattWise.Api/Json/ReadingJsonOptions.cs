using System.Text.Json;
using System.Text.Json.Serialization;

namespace WattWise.Api.Json;

/// <summary>
/// The strict JSON settings of the endpoints that read a reading body (the import and the readings' add and edit), used only
/// there; the Api's own JSON settings are unchanged. A copy of <see cref="JsonSerializerOptions.Strict"/> (unknown members,
/// duplicate properties, wrong-case names, nulls for non-null members and missing required members all fail), with camel case,
/// numbers only as JSON numbers, the smallest depth that fits the import body, and converters that cap the arrays, require UTC
/// times and read no quoted or numeric enum.
/// </summary>
internal static class ReadingJsonOptions
{
    /// <summary>The import body's containers: the object, <c>series</c>, one series and its <c>values</c>.</summary>
    public const int MaxDepth = 4;

    public static JsonSerializerOptions Instance { get; } = Create();

    private static JsonSerializerOptions Create()
    {
        JsonSerializerOptions options = new(JsonSerializerOptions.Strict)
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            NumberHandling = JsonNumberHandling.Strict,
            MaxDepth = MaxDepth,
        };
        options.Converters.Add(new UtcDateTimeOffsetJsonConverter());
        options.Converters.Add(new CappedDecimalArrayJsonConverter());
        options.Converters.Add(new CappedIndexArrayJsonConverter());
        return options;
    }
}
