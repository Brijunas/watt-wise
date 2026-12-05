using System.Globalization;
using System.Text.Json;

using NodaTime;

using WattWise.Api.Endpoints;
using WattWise.Api.Json;
using WattWise.Domain.Consumption;

namespace WattWise.Api.Tests.Json;

/// <summary>The add and edit bodies and the readings responses under <see cref="ReadingJsonOptions"/>.</summary>
public class ReadingBodiesTests
{
    private const string Add =
        """{"energyType":"P-","startUtc":"2026-01-01T00:15:00Z","resolutionMinutes":15,"kwh":1.5,"conflictPolicy":"fillMissing"}""";

    private const string Edit = """{"energyType":"P+","startUtc":"2026-01-01T00:15:00+00:00","kwh":2.25}""";

    private static string DescribeAdd(AddReadingRequest request) =>
        string.Create(CultureInfo.InvariantCulture, $"{EnergyTypeCodes.ToCode(request.EnergyType)}|{Instant.FromDateTimeOffset(request.StartUtc)}|{request.ResolutionMinutes}|{request.Kwh}|{request.ConflictPolicy}");

    private static string DescribeEdit(EditReadingRequest request) =>
        string.Create(CultureInfo.InvariantCulture, $"{EnergyTypeCodes.ToCode(request.EnergyType)}|{Instant.FromDateTimeOffset(request.StartUtc)}|{request.Kwh}");

    [Fact]
    public void An_add_body_is_read_member_by_member()
    {
        Assert.Equal(
            "P-|2026-01-01T00:15:00Z|15|1.5|FillMissing",
            DescribeAdd(JsonSerializer.Deserialize<AddReadingRequest>(Add, ReadingJsonOptions.Instance)!));
    }

    [Fact]
    public void An_edit_body_is_read_member_by_member_with_a_zero_offset_start()
    {
        Assert.Equal(
            "P+|2026-01-01T00:15:00Z|2.25",
            DescribeEdit(JsonSerializer.Deserialize<EditReadingRequest>(Edit, ReadingJsonOptions.Instance)!));
    }

    [Theory]
    [InlineData("\"kwh\":1.5", "\"kwh\":\"1.5\"")]
    [InlineData("\"resolutionMinutes\":15", "\"resolutionMinutes\":\"15\"")]
    [InlineData("\"kwh\":1.5", "\"kwh\":NaN")]
    [InlineData("\"kwh\":1.5", "\"kwh\":1.5,\"extra\":1")]
    [InlineData("\"kwh\":1.5", "\"Kwh\":1.5")]
    [InlineData("\"energyType\"", "\"EnergyType\"")]
    [InlineData("\"P-\"", "\"p-\"")]
    [InlineData("\"fillMissing\"", "\"FillMissing\"")]
    [InlineData("\"fillMissing\"", "1")]
    [InlineData("\"startUtc\":\"2026-01-01T00:15:00Z\"", "\"startUtc\":\"2026-01-01T02:15:00+02:00\"")]
    [InlineData("\"startUtc\":\"2026-01-01T00:15:00Z\"", "\"startUtc\":\"2026-01-01T00:15:00\"")]
    [InlineData("\"kwh\":1.5,", "")]
    [InlineData("\"conflictPolicy\":\"fillMissing\"", "\"conflictPolicy\":\"fillMissing\",\"conflictPolicy\":\"overwrite\"")]
    public void An_add_body_the_strict_settings_refuse_is_a_JsonException(string find, string replace)
    {
        Assert.Contains(find, Add, StringComparison.Ordinal);

        Assert.ThrowsAny<JsonException>(() => JsonSerializer.Deserialize<AddReadingRequest>(Add.Replace(find, replace, StringComparison.Ordinal), ReadingJsonOptions.Instance));
    }

    [Theory]
    [InlineData("\"kwh\":2.25", "\"kwh\":\"2.25\"")]
    [InlineData("\"kwh\":2.25", "\"kwh\":2.25,\"resolutionMinutes\":15")]
    [InlineData("\"kwh\":2.25", "\"KWH\":2.25")]
    [InlineData("\"P+\"", "\"P\"")]
    [InlineData("\"startUtc\":\"2026-01-01T00:15:00+00:00\"", "\"startUtc\":\"2026-01-01T00:15:00+01:00\"")]
    [InlineData(",\"kwh\":2.25", "")]
    [InlineData("\"energyType\":\"P+\",", "")]
    public void An_edit_body_the_strict_settings_refuse_is_a_JsonException(string find, string replace)
    {
        Assert.Contains(find, Edit, StringComparison.Ordinal);

        Assert.ThrowsAny<JsonException>(() => JsonSerializer.Deserialize<EditReadingRequest>(Edit.Replace(find, replace, StringComparison.Ordinal), ReadingJsonOptions.Instance));
    }

    [Fact]
    public void A_reading_response_is_written_with_the_wire_names_a_plus_zero_offset_start_and_lowercase_words()
    {
        ReadingResponse reading = new(new DateTimeOffset(2026, 1, 1, 0, 15, 0, TimeSpan.Zero), 15, 1.5m, ReadingSource.Manual, ReadingQuality.Estimated);

        Assert.Equal(
            """{"startUtc":"2026-01-01T00:15:00+00:00","resolutionMinutes":15,"kwh":1.5,"source":"manual","quality":"estimated"}""",
            JsonSerializer.Serialize(reading, ReadingJsonOptions.Instance));
    }

    [Fact]
    public void An_add_response_with_no_reading_writes_the_outcome_and_a_null_reading()
    {
        Assert.Equal(
            """{"outcome":"unchanged","reading":null}""",
            JsonSerializer.Serialize(new AddReadingResponse(ManualReadingOutcome.Unchanged, null), ReadingJsonOptions.Instance));
    }

    [Fact]
    public void A_page_response_is_written_with_the_wire_names_and_null_ends_when_empty()
    {
        ReadingsPageResponse page = new([], null, 0, null, null);

        Assert.Equal(
            """{"readings":[],"nextCursor":null,"totalReadings":0,"firstStartUtc":null,"lastStartUtc":null}""",
            JsonSerializer.Serialize(page, ReadingJsonOptions.Instance));
    }

    [Fact]
    public void A_page_response_writes_the_extent_with_a_plus_zero_offset()
    {
        ReadingsPageResponse page = new(
            [],
            "2026-01-01T00:15:00Z",
            1001,
            new DateTimeOffset(2025, 1, 1, 0, 0, 0, TimeSpan.Zero),
            new DateTimeOffset(2026, 1, 1, 0, 15, 0, TimeSpan.Zero));

        Assert.Equal(
            """{"readings":[],"nextCursor":"2026-01-01T00:15:00Z","totalReadings":1001,"firstStartUtc":"2025-01-01T00:00:00+00:00","lastStartUtc":"2026-01-01T00:15:00+00:00"}""",
            JsonSerializer.Serialize(page, ReadingJsonOptions.Instance));
    }

    [Fact]
    public void A_range_delete_response_is_written_as_deletedReadings()
    {
        Assert.Equal("""{"deletedReadings":25}""", JsonSerializer.Serialize(new DeleteReadingRangeResponse(25), ReadingJsonOptions.Instance));
    }

    [Fact]
    public void The_text_forms_of_the_requests_and_the_reading_never_show_a_kWh_or_a_time()
    {
        Assert.Equal(
            (
                "AddReadingRequest { EnergyType = PMinus, ResolutionMinutes = 15, ConflictPolicy = FillMissing }",
                "EditReadingRequest { EnergyType = PPlus }",
                "ReadingResponse { ResolutionMinutes = 60, Source = Manual, Quality = Measured }"),
            (
                JsonSerializer.Deserialize<AddReadingRequest>(Add, ReadingJsonOptions.Instance)!.ToString(),
                JsonSerializer.Deserialize<EditReadingRequest>(Edit, ReadingJsonOptions.Instance)!.ToString(),
                new ReadingResponse(new DateTimeOffset(2026, 1, 1, 0, 0, 0, TimeSpan.Zero), 60, 123456.789m, ReadingSource.Manual, ReadingQuality.Measured).ToString()));
    }
}
