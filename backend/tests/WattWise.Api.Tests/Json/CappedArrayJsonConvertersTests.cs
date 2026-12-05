using System.Text;
using System.Text.Json;

using WattWise.Api.Json;

namespace WattWise.Api.Tests.Json;

/// <summary>The converters are called directly on a reader at a token that is not an array, so their own guard is pinned whatever the serializer does before them.</summary>
public class CappedArrayJsonConvertersTests
{
    private static Exception? ReadDecimals(string json)
    {
        Utf8JsonReader reader = new(Encoding.UTF8.GetBytes(json));
        reader.Read();
        try
        {
            new CappedDecimalArrayJsonConverter().Read(ref reader, typeof(decimal?[]), new JsonSerializerOptions());
            return null;
        }
        catch (JsonException exception)
        {
            return exception;
        }
    }

    private static Exception? ReadIndexes(string json)
    {
        Utf8JsonReader reader = new(Encoding.UTF8.GetBytes(json));
        reader.Read();
        try
        {
            new CappedIndexArrayJsonConverter().Read(ref reader, typeof(int[]), new JsonSerializerOptions());
            return null;
        }
        catch (JsonException exception)
        {
            return exception;
        }
    }

    [Theory]
    [InlineData("5")]
    [InlineData("\"x\"")]
    [InlineData("{}")]
    [InlineData("null")]
    public void The_decimal_array_converter_refuses_a_token_that_is_not_an_array(string json)
    {
        Assert.Equal("Not an array.", ReadDecimals(json)?.Message);
    }

    [Theory]
    [InlineData("5")]
    [InlineData("\"x\"")]
    [InlineData("{}")]
    [InlineData("null")]
    public void The_index_array_converter_refuses_a_token_that_is_not_an_array(string json)
    {
        Assert.Equal("Not an array.", ReadIndexes(json)?.Message);
    }

    [Fact]
    public void The_decimal_array_converter_refuses_an_element_that_is_not_a_number_or_null()
    {
        Assert.Equal("Not a number or null.", ReadDecimals("[\"1\"]")?.Message);
    }

    [Fact]
    public void The_index_array_converter_refuses_an_element_that_is_not_an_integer()
    {
        Assert.Equal("Not an integer.", ReadIndexes("[1.5]")?.Message);
    }
}
