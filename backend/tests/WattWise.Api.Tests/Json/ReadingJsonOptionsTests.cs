using System.Text.Json;

using NodaTime;

using WattWise.Api.Endpoints;
using WattWise.Api.Json;
using WattWise.Domain.Consumption;

namespace WattWise.Api.Tests.Json;

public class ReadingJsonOptionsTests
{
    private const string Base =
        """{"series":[{"energyType":"P+","resolutionMinutes":15,"startUtc":"2026-01-01T00:00:00Z","values":[1.5,null],"estimated":[0]}],"conflictPolicy":"overwrite","dryRun":false}""";

    private static ImportReadingsRequest? Read(string body) => JsonSerializer.Deserialize<ImportReadingsRequest>(body, ReadingJsonOptions.Instance);

    private static string Describe(ImportReadingsRequest request)
    {
        ImportSeriesRequest series = Assert.Single(request.Series);
        return $"{EnergyTypeCodes.ToCode(series.EnergyType)}|{series.ResolutionMinutes}|{Instant.FromDateTimeOffset(series.StartUtc)}|{string.Join(",", series.Values.Select(value => value?.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? "null"))}|{string.Join(",", series.Estimated)}|{request.ConflictPolicy}|{request.DryRun}|{request.PermittedPowerKw?.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? "none"}";
    }

    [Fact]
    public void A_complete_body_is_read_member_by_member()
    {
        Assert.Equal("P+|15|2026-01-01T00:00:00Z|1.5,null|0|Overwrite|False|none", Describe(Read(Base)!));
    }

    [Fact]
    public void A_start_written_with_a_zero_offset_is_the_same_instant()
    {
        string withOffset = Base.Replace("2026-01-01T00:00:00Z", "2026-01-01T00:00:00+00:00");

        Assert.Equal(Describe(Read(Base)!), Describe(Read(withOffset)!));
    }

    [Fact]
    public void The_permitted_power_is_read_as_a_number_and_may_be_null_or_missing()
    {
        string[] powers =
        [
            Describe(Read(Base.Replace("\"dryRun\":false", "\"dryRun\":true,\"permittedPowerKw\":7.5"))!),
            Describe(Read(Base.Replace("\"dryRun\":false", "\"dryRun\":true,\"permittedPowerKw\":null"))!),
        ];

        Assert.Equal(
            ["P+|15|2026-01-01T00:00:00Z|1.5,null|0|Overwrite|True|7.5", "P+|15|2026-01-01T00:00:00Z|1.5,null|0|Overwrite|True|none"],
            powers);
    }

    [Fact]
    public void The_fill_missing_policy_is_read()
    {
        Assert.Equal(ConflictPolicy.FillMissing, Read(Base.Replace("\"overwrite\"", "\"fillMissing\""))!.ConflictPolicy);
    }

    [Fact]
    public void The_minus_energy_type_is_read()
    {
        Assert.Equal(EnergyType.PMinus, Read(Base.Replace("\"P+\"", "\"P-\""))!.Series[0].EnergyType);
    }

    [Theory]
    [InlineData("\"dryRun\":false", "\"dryRun\":false,\"dryRun\":true")]
    [InlineData("\"resolutionMinutes\":15", "\"resolutionMinutes\":\"15\"")]
    [InlineData("[1.5,null]", "[\"1.5\",null]")]
    [InlineData("[0]", "[\"0\"]")]
    [InlineData("[0]", "[0.5]")]
    [InlineData("\"dryRun\":false", "\"dryRun\":false,\"permittedPowerKw\":\"5\"")]
    [InlineData("\"dryRun\":false", "\"dryRun\":false,\"address\":\"Gatve 1\"")]
    [InlineData("\"estimated\":[0]", "\"estimated\":[0],\"address\":\"Gatve 1\"")]
    [InlineData("\"series\"", "\"Series\"")]
    [InlineData("\"dryRun\"", "\"DryRun\"")]
    [InlineData("\"energyType\"", "\"EnergyType\"")]
    [InlineData("\"conflictPolicy\"", "\"CONFLICTPOLICY\"")]
    [InlineData("\"P+\"", "\"p+\"")]
    [InlineData("\"P+\"", "0")]
    [InlineData("\"P+\"", "\"PPlus\"")]
    [InlineData("\"overwrite\"", "\"Overwrite\"")]
    [InlineData("\"overwrite\"", "0")]
    [InlineData("\"overwrite\"", "\"fillmissing\"")]
    [InlineData("[1.5,null]", "[NaN,null]")]
    [InlineData("[1.5,null]", "[Infinity]")]
    [InlineData("[1.5,null]", "[1e400]")]
    [InlineData("[1.5,null]", "[true]")]
    [InlineData("[1.5,null]", "5")]
    [InlineData("[1.5,null]", "{}")]
    [InlineData("[1.5,null]", "\"x\"")]
    [InlineData("[0]", "5")]
    [InlineData("[0]", "\"x\"")]
    [InlineData("[1.5,null]", "[[1.5]]")]
    [InlineData("[1.5,null]", "null")]
    [InlineData("[0]", "null")]
    [InlineData("[0]", "{}")]
    [InlineData("\"dryRun\":false", "\"dryRun\":\"false\"")]
    [InlineData("\"dryRun\":false", "\"dryRun\":0")]
    [InlineData("\"2026-01-01T00:00:00Z\"", "\"2026-01-01T02:00:00+02:00\"")]
    [InlineData("\"2026-01-01T00:00:00Z\"", "\"2026-01-01T00:00:00\"")]
    [InlineData("\"2026-01-01T00:00:00Z\"", "\"not a time\"")]
    [InlineData("\"2026-01-01T00:00:00Z\"", "1767225600")]
    [InlineData(",\"dryRun\":false", "")]
    [InlineData(",\"conflictPolicy\":\"overwrite\"", "")]
    [InlineData("\"values\":[1.5,null],", "")]
    [InlineData(",\"estimated\":[0]", "")]
    public void A_body_that_breaks_the_strict_settings_is_a_JsonException(string find, string replace)
    {
        Assert.Contains(find, Base, StringComparison.Ordinal);

        Assert.ThrowsAny<JsonException>(() => Read(Base.Replace(find, replace)));
    }

    [Fact]
    public void A_series_that_is_null_is_a_JsonException()
    {
        Assert.ThrowsAny<JsonException>(() => Read("""{"series":null,"conflictPolicy":"overwrite","dryRun":false}"""));
    }

    [Fact]
    public void A_body_that_is_the_json_null_reads_as_null()
    {
        Assert.Null(Read("null"));
    }

    [Fact]
    public void A_body_nested_deeper_than_the_schema_is_a_JsonException()
    {
        Assert.ThrowsAny<JsonException>(() => Read(Base.Replace("\"estimated\":[0]", "\"estimated\":[0],\"x\":{\"y\":{}}")));
    }

    [Fact]
    public void A_values_array_of_the_most_slots_is_read_and_one_more_element_is_a_JsonException()
    {
        static string Body(int count) => Base.Replace("[1.5,null]", $"[{string.Join(",", Enumerable.Repeat("1", count))}]");

        Assert.Equal(
            (ImportBounds.MaxSlots, true),
            (Read(Body(ImportBounds.MaxSlots))!.Series[0].Values.Length, Record.Exception(() => Read(Body(ImportBounds.MaxSlots + 1))) is JsonException));
    }

    [Fact]
    public void An_estimated_array_of_the_most_slots_is_read_and_one_more_element_is_a_JsonException()
    {
        static string Body(int count) => Base.Replace("[0]", $"[{string.Join(",", Enumerable.Range(0, count))}]");

        Assert.Equal(
            (ImportBounds.MaxSlots, true),
            (Read(Body(ImportBounds.MaxSlots))!.Series[0].Estimated.Length, Record.Exception(() => Read(Body(ImportBounds.MaxSlots + 1))) is JsonException));
    }

    // characterization: backend/docs/features/consumption-api.md:85 (instants are written ISO 8601 with +00:00)
    [Fact]
    public void A_request_is_written_with_the_wire_names_and_values()
    {
        ImportReadingsRequest request = new(
            [new ImportSeriesRequest(EnergyType.PMinus, 60, new DateTimeOffset(2026, 1, 1, 0, 0, 0, TimeSpan.Zero), [1.5m, null], [0])],
            ConflictPolicy.FillMissing,
            true,
            7.5m);

        Assert.Equal(
            """{"series":[{"energyType":"P-","resolutionMinutes":60,"startUtc":"2026-01-01T00:00:00+00:00","values":[1.5,null],"estimated":[0]}],"conflictPolicy":"fillMissing","dryRun":true,"permittedPowerKw":7.5}""",
            JsonSerializer.Serialize(request, ReadingJsonOptions.Instance));
    }

    // characterization: backend/docs/features/consumption-api.md:85 (instants are written ISO 8601 with +00:00)
    [Fact]
    public void An_overwrite_policy_and_a_P_plus_series_are_written_by_their_codes()
    {
        ImportReadingsRequest request = new(
            [new ImportSeriesRequest(EnergyType.PPlus, 15, new DateTimeOffset(2026, 1, 1, 0, 0, 0, TimeSpan.Zero), [2m], [])],
            ConflictPolicy.Overwrite,
            false,
            7.5m);

        Assert.Equal(
            """{"series":[{"energyType":"P+","resolutionMinutes":15,"startUtc":"2026-01-01T00:00:00+00:00","values":[2],"estimated":[]}],"conflictPolicy":"overwrite","dryRun":false,"permittedPowerKw":7.5}""",
            // The default encoder escapes the plus sign as a six-character JSON escape; a reader decodes it back to P+.
            JsonSerializer.Serialize(request, ReadingJsonOptions.Instance).Replace("\\u002B", "+", StringComparison.Ordinal));
    }

    [Fact]
    public void The_text_form_of_a_request_never_shows_the_values()
    {
        ImportReadingsRequest request = new(
            [new ImportSeriesRequest(EnergyType.PPlus, 15, new DateTimeOffset(2026, 1, 1, 0, 0, 0, TimeSpan.Zero), [123456.789m], [])],
            ConflictPolicy.Overwrite,
            false,
            654321.5m);

        Assert.Equal(
            ("ImportReadingsRequest { Series = 1, ConflictPolicy = Overwrite, DryRun = False }", "ImportSeriesRequest { EnergyType = PPlus, ResolutionMinutes = 15 }"),
            (request.ToString(), request.Series[0].ToString()));
    }
}
