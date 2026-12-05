using System.Text.Json;
using System.Text.Json.Serialization;

using WattWise.Domain.Consumption;

namespace WattWise.Api.Json;

/// <summary>Reads and writes a reading's source as exactly <c>"imported"</c> or <c>"manual"</c>: case-sensitive, and no number is accepted.</summary>
public sealed class ReadingSourceJsonConverter : JsonConverter<ReadingSource>
{
    public const string Imported = "imported";
    public const string Manual = "manual";

    public override ReadingSource Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.String)
        {
            switch (reader.GetString())
            {
                case Imported:
                    return ReadingSource.Imported;
                case Manual:
                    return ReadingSource.Manual;
            }
        }

        throw new JsonException("Not a known source.");
    }

    public override void Write(Utf8JsonWriter writer, ReadingSource value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(value == ReadingSource.Imported ? Imported : Manual);
    }
}
