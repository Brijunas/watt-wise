using System.Text.Json;
using System.Text.Json.Serialization;

using WattWise.Domain.Consumption;

namespace WattWise.Api.Json;

/// <summary>Reads and writes a reading's quality as exactly <c>"measured"</c> or <c>"estimated"</c>: case-sensitive, and no number is accepted.</summary>
public sealed class ReadingQualityJsonConverter : JsonConverter<ReadingQuality>
{
    public const string Measured = "measured";
    public const string Estimated = "estimated";

    public override ReadingQuality Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.String)
        {
            switch (reader.GetString())
            {
                case Measured:
                    return ReadingQuality.Measured;
                case Estimated:
                    return ReadingQuality.Estimated;
            }
        }

        throw new JsonException("Not a known quality.");
    }

    public override void Write(Utf8JsonWriter writer, ReadingQuality value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(value == ReadingQuality.Measured ? Measured : Estimated);
    }
}
