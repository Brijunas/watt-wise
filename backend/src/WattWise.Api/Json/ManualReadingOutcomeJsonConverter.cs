using System.Text.Json;
using System.Text.Json.Serialization;

using WattWise.Domain.Consumption;

namespace WattWise.Api.Json;

/// <summary>Reads and writes the outcome of adding a reading as exactly <c>"added"</c>, <c>"replaced"</c> or <c>"unchanged"</c>: case-sensitive, and no number is accepted.</summary>
public sealed class ManualReadingOutcomeJsonConverter : JsonConverter<ManualReadingOutcome>
{
    public const string Added = "added";
    public const string Replaced = "replaced";
    public const string Unchanged = "unchanged";

    public override ManualReadingOutcome Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.String)
        {
            switch (reader.GetString())
            {
                case Added:
                    return ManualReadingOutcome.Added;
                case Replaced:
                    return ManualReadingOutcome.Replaced;
                case Unchanged:
                    return ManualReadingOutcome.Unchanged;
            }
        }

        throw new JsonException("Not a known outcome.");
    }

    public override void Write(Utf8JsonWriter writer, ManualReadingOutcome value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(value switch
        {
            ManualReadingOutcome.Added => Added,
            ManualReadingOutcome.Replaced => Replaced,
            ManualReadingOutcome.Unchanged => Unchanged,
        });
    }
}
