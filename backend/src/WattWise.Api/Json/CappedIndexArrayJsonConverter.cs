using System.Text.Json;
using System.Text.Json.Serialization;

using WattWise.Domain.Consumption;

namespace WattWise.Api.Json;

/// <summary>Reads an array of JSON integers as slot indexes. It stops with an error at the first element past <see cref="ImportBounds.MaxSlots"/>, so a longer array is never built.</summary>
public sealed class CappedIndexArrayJsonConverter : JsonConverter<int[]>
{
    public override int[] Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType != JsonTokenType.StartArray)
        {
            throw new JsonException("Not an array.");
        }

        List<int> indexes = [];
        while (reader.Read())
        {
            if (reader.TokenType == JsonTokenType.EndArray)
            {
                return [.. indexes];
            }

            if (indexes.Count == ImportBounds.MaxSlots)
            {
                throw new JsonException("Too many elements.");
            }

            if (reader.TokenType != JsonTokenType.Number || !reader.TryGetInt32(out int index))
            {
                throw new JsonException("Not an integer.");
            }

            indexes.Add(index);
        }

        throw new JsonException("The array is not closed.");
    }

    public override void Write(Utf8JsonWriter writer, int[] value, JsonSerializerOptions options)
    {
        writer.WriteStartArray();
        foreach (int index in value)
        {
            writer.WriteNumberValue(index);
        }

        writer.WriteEndArray();
    }
}
