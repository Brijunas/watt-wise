using System.Text.Json;
using System.Text.Json.Serialization;

using WattWise.Domain.Consumption;

namespace WattWise.Api.Json;

/// <summary>Reads an array of JSON numbers and nulls as kWh values. It stops with an error at the first element past <see cref="ImportBounds.MaxSlots"/>, so a longer array is never built.</summary>
public sealed class CappedDecimalArrayJsonConverter : JsonConverter<decimal?[]>
{
    public override decimal?[] Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType != JsonTokenType.StartArray)
        {
            throw new JsonException("Not an array.");
        }

        List<decimal?> values = [];
        while (reader.Read())
        {
            if (reader.TokenType == JsonTokenType.EndArray)
            {
                return [.. values];
            }

            if (values.Count == ImportBounds.MaxSlots)
            {
                throw new JsonException("Too many elements.");
            }

            switch (reader.TokenType)
            {
                case JsonTokenType.Null:
                    values.Add(null);
                    break;
                case JsonTokenType.Number when reader.TryGetDecimal(out decimal value):
                    values.Add(value);
                    break;
                default:
                    throw new JsonException("Not a number or null.");
            }
        }

        throw new JsonException("The array is not closed.");
    }

    public override void Write(Utf8JsonWriter writer, decimal?[] value, JsonSerializerOptions options)
    {
        writer.WriteStartArray();
        foreach (decimal? item in value)
        {
            if (item is { } number)
            {
                writer.WriteNumberValue(number);
            }
            else
            {
                writer.WriteNullValue();
            }
        }

        writer.WriteEndArray();
    }
}
