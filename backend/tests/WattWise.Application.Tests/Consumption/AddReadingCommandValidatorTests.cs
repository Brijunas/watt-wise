using FluentValidation.Results;

using NodaTime.Text;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Tests.Consumption;

public class AddReadingCommandValidatorTests
{
    private static async Task<string> ErrorsOfAsync(
        string start = "2026-01-01T00:00:00Z",
        int resolution = 15,
        decimal kwh = 1m,
        EnergyType energyType = EnergyType.PPlus,
        ConflictPolicy policy = ConflictPolicy.Overwrite)
    {
        AddReadingCommand command = new(Guid.NewGuid(), Guid.NewGuid(), energyType, InstantPattern.ExtendedIso.Parse(start).Value, resolution, kwh, policy);
        ValidationResult result = await new AddReadingCommandValidator().ValidateAsync(command, TestContext.Current.CancellationToken);
        return string.Join(" || ", result.Errors.Select(error => $"{error.PropertyName}: {error.ErrorMessage}"));
    }

    [Theory]
    [InlineData("2026-01-01T00:00:00Z", 15, "0")]
    [InlineData("2026-01-01T00:15:00Z", 15, "1.250")]
    [InlineData("2026-01-01T01:00:00Z", 60, "999999999.999")]
    [InlineData("0001-01-01T00:00:00Z", 60, "1")]
    [InlineData("9000-12-31T21:45:00Z", 15, "1")]
    public async Task A_valid_reading_has_no_errors(string start, int resolution, string kwh)
    {
        Assert.Equal(string.Empty, await ErrorsOfAsync(start, resolution, decimal.Parse(kwh, System.Globalization.CultureInfo.InvariantCulture)));
    }

    [Theory]
    [InlineData("2026-01-01T00:10:00Z", 15)]
    [InlineData("2026-01-01T00:15:00Z", 60)]
    [InlineData("2026-01-01T00:00:00.001Z", 15)]
    public async Task A_start_not_aligned_to_the_resolution_is_rejected(string start, int resolution)
    {
        Assert.Equal("StartUtc: 'Start Utc' must be aligned to the resolution.", await ErrorsOfAsync(start, resolution));
    }

    [Theory]
    [InlineData("0000-12-31T23:45:00Z")]
    [InlineData("9000-12-31T22:00:00Z")]
    public async Task A_start_outside_the_years_the_readings_accept_is_rejected_without_an_alignment_message(string start)
    {
        Assert.Equal("StartUtc: 'Start Utc' must be a valid time.", await ErrorsOfAsync(start));
    }

    [Fact]
    public async Task A_resolution_of_30_is_rejected_without_an_alignment_message()
    {
        Assert.Equal("ResolutionMinutes: 'Resolution Minutes' must be 15 or 60.", await ErrorsOfAsync("2026-01-01T00:10:00Z", 30));
    }

    [Theory]
    [InlineData("-1", "Kwh: 'Kwh' must not be negative.")]
    [InlineData("1000000000", "Kwh: 'Kwh' must not be above 999999999.999.")]
    [InlineData("0.0001", "Kwh: 'Kwh' must not have more than 3 decimals.")]
    public async Task A_kwh_that_breaks_one_rule_gives_that_rules_message_and_never_the_value(string kwh, string expected)
    {
        Assert.Equal(expected, await ErrorsOfAsync(kwh: decimal.Parse(kwh, System.Globalization.CultureInfo.InvariantCulture)));
    }

    [Theory]
    [InlineData("-0.0001", "Kwh: 'Kwh' must not be negative.")]
    [InlineData("1000000000.0001", "Kwh: 'Kwh' must not be above 999999999.999.")]
    public async Task A_kwh_that_breaks_two_rules_gives_only_the_first_rules_message(string kwh, string expected)
    {
        Assert.Equal(expected, await ErrorsOfAsync(kwh: decimal.Parse(kwh, System.Globalization.CultureInfo.InvariantCulture)));
    }

    [Fact]
    public async Task An_unknown_energy_type_is_rejected()
    {
        Assert.Equal("EnergyType: 'Energy Type' is not a known energy type.", await ErrorsOfAsync(energyType: (EnergyType)7));
    }

    [Fact]
    public async Task An_unknown_conflict_policy_is_rejected()
    {
        Assert.Equal("ConflictPolicy: 'Conflict Policy' is not a known conflict policy.", await ErrorsOfAsync(policy: (ConflictPolicy)7));
    }
}
