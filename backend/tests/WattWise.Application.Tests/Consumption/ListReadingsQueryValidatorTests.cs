using FluentValidation.Results;

using WattWise.Application.Consumption;

namespace WattWise.Application.Tests.Consumption;

public class ListReadingsQueryValidatorTests
{
    private const string CursorMessage = "Cursor: 'Cursor' must be a cursor the list returned for the same range.";

    private static async Task<string> ErrorsOfAsync(string? from, string? to, string? cursor, string? energyType = "P+")
    {
        ValidationResult result = await new ListReadingsQueryValidator()
            .ValidateAsync(new ListReadingsQuery(Guid.NewGuid(), Guid.NewGuid(), energyType, from, to, cursor), TestContext.Current.CancellationToken);
        return string.Join(" || ", result.Errors.Select(error => $"{error.PropertyName}: {error.ErrorMessage}"));
    }

    // 2026-01-01..2026-01-31 in Vilnius is [2025-12-31T22:00Z, 2026-01-31T22:00Z): both edges' cursors are inside.
    [Theory]
    [InlineData(null)]
    [InlineData("2025-12-31T22:00:00Z")]
    [InlineData("2026-01-31T21:45:00Z")]
    [InlineData("2026-01-11T07:45:00+00:00")]
    public async Task A_valid_query_with_and_without_a_cursor_has_no_errors(string? cursor)
    {
        Assert.Equal(string.Empty, await ErrorsOfAsync("2026-01-01", "2026-01-31", cursor));
    }

    [Fact]
    public async Task An_unknown_energy_type_is_rejected()
    {
        Assert.Equal("EnergyType: 'Energy Type' must be P+ or P- (URL-encoded P%2B).", await ErrorsOfAsync("2026-01-01", "2026-01-31", null, "P "));
    }

    [Theory]
    [InlineData("garbage")]
    [InlineData("2026-13-45T00:00:00Z")]
    [InlineData("garbage+00:00")]
    [InlineData("")]
    [InlineData("2026-01-11T07:45:00 00:00")]
    [InlineData("2026-01-11T09:45:00+02:00")]
    [InlineData("2025-12-31T21:45:00Z")]
    [InlineData("2026-01-31T22:00:00Z")]
    public async Task A_cursor_that_does_not_parse_or_lies_outside_the_range_is_rejected_without_echoing_it(string cursor)
    {
        Assert.Equal(CursorMessage, await ErrorsOfAsync("2026-01-01", "2026-01-31", cursor));
    }

    [Fact]
    public async Task A_bad_range_reports_the_range_only_and_not_the_cursor()
    {
        Assert.Equal("To: 'To' must not be before 'from'.", await ErrorsOfAsync("2026-01-31", "2026-01-01", "garbage"));
    }

    [Fact]
    public async Task A_missing_from_reports_that_field_only_and_not_the_cursor()
    {
        Assert.Equal(
            "From: 'From' must be a date like 2026-10-25, in the years 1 to 9000.",
            await ErrorsOfAsync(null, "2026-01-31", "garbage"));
    }
}
