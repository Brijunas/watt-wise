using FluentValidation.Results;

using WattWise.Application.Consumption;

namespace WattWise.Application.Tests.Consumption;

public class DeleteReadingCommandValidatorTests
{
    private const string EnergyMessage = "EnergyType: 'Energy Type' must be P+ or P- (URL-encoded P%2B).";
    private const string StartMessage = "StartUtc: 'Start Utc' must be a time in UTC like 2026-01-01T22:00:00Z (or +00:00, URL-encoded).";

    private static async Task<string> ErrorsOfAsync(string? energyType, string? start)
    {
        ValidationResult result = await new DeleteReadingCommandValidator()
            .ValidateAsync(new DeleteReadingCommand(Guid.NewGuid(), Guid.NewGuid(), energyType, start), TestContext.Current.CancellationToken);
        return string.Join(" || ", result.Errors.Select(error => $"{error.PropertyName}: {error.ErrorMessage}"));
    }

    [Theory]
    [InlineData("P+", "2026-01-01T00:00:00Z")]
    [InlineData("P-", "2026-01-01T00:00:00+00:00")]
    [InlineData("P+", "0001-01-01T00:00:00Z")]
    [InlineData("P+", "9000-12-31T21:45:00Z")]
    public async Task A_known_energy_type_and_a_utc_start_have_no_errors(string energyType, string start)
    {
        Assert.Equal(string.Empty, await ErrorsOfAsync(energyType, start));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("p+")]
    [InlineData("P")]
    [InlineData("P ")]
    [InlineData("P+ ")]
    [InlineData("secret-energy")]
    public async Task An_energy_type_that_is_not_P_plus_or_P_minus_is_rejected_without_echoing_it(string? energyType)
    {
        Assert.Equal(EnergyMessage, await ErrorsOfAsync(energyType, "2026-01-01T00:00:00Z"));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("nonsense")]
    [InlineData("2026-01-01T00:00:00")]
    [InlineData("2026-01-01T00:00:00 00:00")]
    [InlineData("2026-13-45T00:00:00Z")]
    [InlineData("garbage+00:00")]
    [InlineData("2026-01-01T02:00:00+02:00")]
    [InlineData("2026-01-01T00:00:00+01:00")]
    [InlineData("0000-12-31T23:45:00Z")]
    [InlineData("9000-12-31T22:00:00Z")]
    public async Task A_start_that_is_not_a_utc_time_inside_the_years_is_rejected_without_echoing_it(string? start)
    {
        Assert.Equal(StartMessage, await ErrorsOfAsync("P+", start));
    }
}
