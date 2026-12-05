using FluentValidation.Results;

using WattWise.Application.Consumption;

namespace WattWise.Application.Tests.Consumption;

/// <summary>The range rules are shared with the list's validator (<see cref="ListReadingsQueryValidatorTests"/> checks them with the cursor); here each is shown to apply to the delete.</summary>
public class DeleteReadingRangeCommandValidatorTests
{
    private const string DateMessage = "'{0}' must be a date like 2026-10-25, in the years 1 to 9000.";

    private static async Task<string> ErrorsOfAsync(string? energyType, string? from, string? to)
    {
        ValidationResult result = await new DeleteReadingRangeCommandValidator()
            .ValidateAsync(new DeleteReadingRangeCommand(Guid.NewGuid(), Guid.NewGuid(), energyType, from, to), TestContext.Current.CancellationToken);
        return string.Join(" || ", result.Errors.Select(error => $"{error.PropertyName}: {error.ErrorMessage}"));
    }

    [Theory]
    [InlineData("2026-10-25", "2026-10-25")]
    [InlineData("0001-01-01", "0001-01-02")]
    [InlineData("9000-12-31", "9000-12-31")]
    [InlineData("2026-01-01", "2029-01-31")]
    public async Task A_valid_range_has_no_errors(string from, string to)
    {
        Assert.Equal(string.Empty, await ErrorsOfAsync("P-", from, to));
    }

    [Fact]
    public async Task An_unknown_energy_type_is_rejected()
    {
        Assert.Equal(
            "EnergyType: 'Energy Type' must be P+ or P- (URL-encoded P%2B).",
            await ErrorsOfAsync("P", "2026-10-25", "2026-10-25"));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("2026-13-01")]
    [InlineData("26-1-1")]
    [InlineData("2026-10-25T00:00:00")]
    [InlineData("0000-12-31")]
    [InlineData("9001-01-01")]
    public async Task A_from_that_is_not_a_date_inside_the_years_is_rejected_alone(string? from)
    {
        Assert.Equal(string.Format(System.Globalization.CultureInfo.InvariantCulture, "From: " + DateMessage, "From"), await ErrorsOfAsync("P+", from, "2026-10-25"));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("tomorrow")]
    [InlineData("9001-01-01")]
    public async Task A_to_that_is_not_a_date_inside_the_years_is_rejected_alone(string? to)
    {
        Assert.Equal(string.Format(System.Globalization.CultureInfo.InvariantCulture, "To: " + DateMessage, "To"), await ErrorsOfAsync("P+", "2026-10-25", to));
    }

    [Fact]
    public async Task A_to_before_from_is_rejected()
    {
        Assert.Equal("To: 'To' must not be before 'from'.", await ErrorsOfAsync("P+", "2026-10-26", "2026-10-25"));
    }

    [Theory]
    [InlineData("2026-01-01", "2029-02-01")]
    [InlineData("2026-01-31", "2029-02-28")]
    public async Task A_range_longer_than_37_months_is_rejected(string from, string to)
    {
        Assert.Equal("To: 'To' must be within 37 months of 'from'.", await ErrorsOfAsync("P+", from, to));
    }
}
