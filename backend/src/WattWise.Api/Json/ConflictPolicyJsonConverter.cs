using System.Text.Json;
using System.Text.Json.Serialization;

using WattWise.Domain.Consumption;

namespace WattWise.Api.Json;

/// <summary>Reads and writes a conflict policy as exactly <c>"overwrite"</c> or <c>"fillMissing"</c>: case-sensitive, and no number is accepted.</summary>
public sealed class ConflictPolicyJsonConverter : JsonConverter<ConflictPolicy>
{
    public const string Overwrite = "overwrite";
    public const string FillMissing = "fillMissing";

    public override ConflictPolicy Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.String)
        {
            switch (reader.GetString())
            {
                case Overwrite:
                    return ConflictPolicy.Overwrite;
                case FillMissing:
                    return ConflictPolicy.FillMissing;
            }
        }

        throw new JsonException("Not a known conflict policy.");
    }

    public override void Write(Utf8JsonWriter writer, ConflictPolicy value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(value == ConflictPolicy.Overwrite ? Overwrite : FillMissing);
    }
}
