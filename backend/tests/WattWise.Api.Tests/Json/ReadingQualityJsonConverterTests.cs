using System.Text.Json;

using WattWise.Api.Json;
using WattWise.Domain.Consumption;

namespace WattWise.Api.Tests.Json;

public class ReadingQualityJsonConverterTests
{
    private static readonly JsonSerializerOptions Options = new() { Converters = { new ReadingQualityJsonConverter() } };

    [Theory]
    [InlineData(ReadingQuality.Measured, "\"measured\"")]
    [InlineData(ReadingQuality.Estimated, "\"estimated\"")]
    public void A_quality_is_written_as_its_exact_lowercase_string(ReadingQuality quality, string json)
    {
        Assert.Equal(json, JsonSerializer.Serialize(quality, Options));
    }

    [Theory]
    [InlineData("\"measured\"", ReadingQuality.Measured)]
    [InlineData("\"estimated\"", ReadingQuality.Estimated)]
    public void An_exact_string_is_read(string json, ReadingQuality expected)
    {
        Assert.Equal(expected, JsonSerializer.Deserialize<ReadingQuality>(json, Options));
    }

    [Theory]
    [InlineData("\"Measured\"")]
    [InlineData("\"ESTIMATED\"")]
    [InlineData("0")]
    [InlineData("1")]
    [InlineData("\"guessed\"")]
    [InlineData("\"\"")]
    [InlineData("null")]
    [InlineData("true")]
    public void Anything_but_an_exact_string_is_a_JsonException(string json)
    {
        Assert.ThrowsAny<JsonException>(() => JsonSerializer.Deserialize<ReadingQuality>(json, Options));
    }
}
