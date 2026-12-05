using System.Text.Json;

using WattWise.Api.Json;
using WattWise.Domain.Consumption;

namespace WattWise.Api.Tests.Json;

public class ReadingSourceJsonConverterTests
{
    private static readonly JsonSerializerOptions Options = new() { Converters = { new ReadingSourceJsonConverter() } };

    [Theory]
    [InlineData(ReadingSource.Imported, "\"imported\"")]
    [InlineData(ReadingSource.Manual, "\"manual\"")]
    public void A_source_is_written_as_its_exact_lowercase_string(ReadingSource source, string json)
    {
        Assert.Equal(json, JsonSerializer.Serialize(source, Options));
    }

    [Theory]
    [InlineData("\"imported\"", ReadingSource.Imported)]
    [InlineData("\"manual\"", ReadingSource.Manual)]
    public void An_exact_string_is_read(string json, ReadingSource expected)
    {
        Assert.Equal(expected, JsonSerializer.Deserialize<ReadingSource>(json, Options));
    }

    [Theory]
    [InlineData("\"Imported\"")]
    [InlineData("\"MANUAL\"")]
    [InlineData("0")]
    [InlineData("1")]
    [InlineData("\"robot\"")]
    [InlineData("\"\"")]
    [InlineData("null")]
    [InlineData("true")]
    public void Anything_but_an_exact_string_is_a_JsonException(string json)
    {
        Assert.ThrowsAny<JsonException>(() => JsonSerializer.Deserialize<ReadingSource>(json, Options));
    }
}
