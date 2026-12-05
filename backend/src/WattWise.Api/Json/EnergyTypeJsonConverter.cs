using System.Text.Json;
using System.Text.Json.Serialization;

using WattWise.Domain.Consumption;

namespace WattWise.Api.Json;

/// <summary>Reads and writes an energy type as exactly <c>"P+"</c> or <c>"P-"</c>: case-sensitive, and no number is accepted.</summary>
public sealed class EnergyTypeJsonConverter : JsonConverter<EnergyType>
{
    public override EnergyType Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.String && EnergyTypeCodes.TryParse(reader.GetString(), out EnergyType energyType))
        {
            return energyType;
        }

        throw new JsonException("Not a known energy type.");
    }

    public override void Write(Utf8JsonWriter writer, EnergyType value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(EnergyTypeCodes.ToCode(value));
    }
}
