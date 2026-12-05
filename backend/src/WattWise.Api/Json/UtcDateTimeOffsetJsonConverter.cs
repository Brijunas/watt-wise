using System.Text.Json;
using System.Text.Json.Serialization;

namespace WattWise.Api.Json;

/// <summary>Reads a time that is written in UTC: it ends in <c>Z</c> or <c>+00:00</c>. A time with another offset, or with none, is rejected.</summary>
public sealed class UtcDateTimeOffsetJsonConverter : JsonConverter<DateTimeOffset>
{
    public override DateTimeOffset Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.String
            && reader.TryGetDateTimeOffset(out DateTimeOffset value)
            && value.Offset == TimeSpan.Zero
            && reader.GetString() is { } text
            && (text.EndsWith('Z') || text.EndsWith("+00:00", StringComparison.Ordinal)))
        {
            return value;
        }

        throw new JsonException("Not a time in UTC.");
    }

    public override void Write(Utf8JsonWriter writer, DateTimeOffset value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(value);
    }
}
