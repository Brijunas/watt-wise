using System.Text.Json;

using WattWise.Api.Json;
using WattWise.Domain.Consumption;

namespace WattWise.Api.Tests.Json;

public class ManualReadingOutcomeJsonConverterTests
{
    private static readonly JsonSerializerOptions Options = new() { Converters = { new ManualReadingOutcomeJsonConverter() } };

    [Theory]
    [InlineData(ManualReadingOutcome.Added, "\"added\"")]
    [InlineData(ManualReadingOutcome.Replaced, "\"replaced\"")]
    [InlineData(ManualReadingOutcome.Unchanged, "\"unchanged\"")]
    public void An_outcome_is_written_as_its_exact_lowercase_string(ManualReadingOutcome outcome, string json)
    {
        Assert.Equal(json, JsonSerializer.Serialize(outcome, Options));
    }

    [Theory]
    [InlineData("\"added\"", ManualReadingOutcome.Added)]
    [InlineData("\"replaced\"", ManualReadingOutcome.Replaced)]
    [InlineData("\"unchanged\"", ManualReadingOutcome.Unchanged)]
    public void An_exact_string_is_read(string json, ManualReadingOutcome expected)
    {
        Assert.Equal(expected, JsonSerializer.Deserialize<ManualReadingOutcome>(json, Options));
    }

    [Theory]
    [InlineData("\"Added\"")]
    [InlineData("\"UNCHANGED\"")]
    [InlineData("0")]
    [InlineData("2")]
    [InlineData("\"deleted\"")]
    [InlineData("\"\"")]
    [InlineData("null")]
    [InlineData("false")]
    public void Anything_but_an_exact_string_is_a_JsonException(string json)
    {
        Assert.ThrowsAny<JsonException>(() => JsonSerializer.Deserialize<ManualReadingOutcome>(json, Options));
    }
}
