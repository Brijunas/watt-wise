using FluentValidation.Results;

using NodaTime.Text;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Tests.Consumption;

public class EditReadingCommandValidatorTests
{
    private static async Task<string> ErrorsOfAsync(string start = "2026-01-01T00:00:00Z", decimal kwh = 1m, EnergyType energyType = EnergyType.PPlus)
    {
        EditReadingCommand command = new(Guid.NewGuid(), Guid.NewGuid(), energyType, InstantPattern.ExtendedIso.Parse(start).Value, kwh);
        ValidationResult result = await new EditReadingCommandValidator().ValidateAsync(command, TestContext.Current.CancellationToken);
        return string.Join(" || ", result.Errors.Select(error => $"{error.PropertyName}: {error.ErrorMessage}"));
    }

    [Theory]
    [InlineData("0001-01-01T00:00:00Z")]
    [InlineData("2026-01-01T00:00:00.005Z")]
    [InlineData("9000-12-31T21:45:00Z")]
    public async Task A_start_inside_the_years_is_valid_even_off_a_quarter_hour_since_the_handler_answers_not_found(string start)
    {
        Assert.Equal(string.Empty, await ErrorsOfAsync(start));
    }

    [Theory]
    [InlineData("0000-12-31T23:45:00Z")]
    [InlineData("9000-12-31T22:00:00Z")]
    public async Task A_start_outside_the_years_is_rejected(string start)
    {
        Assert.Equal("StartUtc: 'Start Utc' must be a valid time.", await ErrorsOfAsync(start));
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
    public async Task The_largest_kwh_and_zero_are_valid()
    {
        Assert.Equal(
            string.Empty,
            await ErrorsOfAsync(kwh: 999999999.999m) + await ErrorsOfAsync(kwh: 0m));
    }

    [Fact]
    public async Task An_unknown_energy_type_is_rejected()
    {
        Assert.Equal("EnergyType: 'Energy Type' is not a known energy type.", await ErrorsOfAsync(energyType: (EnergyType)7));
    }
}
