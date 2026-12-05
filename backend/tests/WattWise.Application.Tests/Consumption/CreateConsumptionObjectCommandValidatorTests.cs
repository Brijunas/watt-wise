using FluentValidation.Results;

using WattWise.Application.Consumption;

namespace WattWise.Application.Tests.Consumption;

public class CreateConsumptionObjectCommandValidatorTests
{
    private static async Task<(string, string)[]> ErrorsOfAsync(string? name, decimal? power)
    {
        ValidationResult result = await new CreateConsumptionObjectCommandValidator()
            .ValidateAsync(new CreateConsumptionObjectCommand(Guid.NewGuid(), name, power), TestContext.Current.CancellationToken);
        return [.. result.Errors.Select(error => (error.PropertyName, error.ErrorMessage))];
    }

    [Theory]
    [InlineData("Home", null)]
    [InlineData("Home", "0.001")]
    [InlineData("Home", "11.5")]
    [InlineData("  Home  ", "5")]
    public async Task A_name_and_a_missing_or_valid_power_have_no_errors(string name, string? power)
    {
        Assert.Empty(await ErrorsOfAsync(name, power is null ? null : decimal.Parse(power, System.Globalization.CultureInfo.InvariantCulture)));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("\t\n")]
    public async Task A_missing_empty_or_blank_name_is_rejected(string? name)
    {
        Assert.Equal([("Name", "'Name' must not be empty.")], await ErrorsOfAsync(name, null));
    }

    [Fact]
    public async Task A_name_of_60_characters_is_accepted()
    {
        Assert.Empty(await ErrorsOfAsync(new string('a', 60), null));
    }

    [Fact]
    public async Task A_name_of_60_characters_with_spaces_around_it_is_accepted()
    {
        Assert.Empty(await ErrorsOfAsync("  " + new string('a', 60) + "  ", null));
    }

    [Fact]
    public async Task A_name_of_61_characters_is_rejected()
    {
        Assert.Equal([("Name", "'Name' must be 60 characters or fewer.")], await ErrorsOfAsync(new string('a', 61), null));
    }

    [Fact]
    public async Task A_name_of_61_characters_after_trimming_is_rejected_whatever_surrounds_it()
    {
        Assert.Equal([("Name", "'Name' must be 60 characters or fewer.")], await ErrorsOfAsync(" " + new string('a', 61) + " ", null));
    }

    [Theory]
    [InlineData("0")]
    [InlineData("-1")]
    [InlineData("-5.5")]
    public async Task A_power_that_is_not_greater_than_zero_is_rejected(string power)
    {
        Assert.Equal([("PermittedPowerKw", "'Permitted Power Kw' must be greater than 0.")], await ErrorsOfAsync("Home", decimal.Parse(power, System.Globalization.CultureInfo.InvariantCulture)));
    }

    [Fact]
    public async Task A_power_with_3_decimals_is_accepted()
    {
        Assert.Empty(await ErrorsOfAsync("Home", 1.234m));
    }

    [Fact]
    public async Task A_power_with_4_decimals_is_rejected()
    {
        Assert.Equal([("PermittedPowerKw", "'Permitted Power Kw' must have at most 3 decimals.")], await ErrorsOfAsync("Home", 1.2345m));
    }

    [Fact]
    public async Task A_power_with_trailing_zeros_past_3_decimals_is_accepted()
    {
        Assert.Empty(await ErrorsOfAsync("Home", 1.5000m));
    }

    [Fact]
    public async Task A_name_and_a_power_that_are_both_wrong_give_both_errors()
    {
        Assert.Equal(
            [("Name", "'Name' must not be empty."), ("PermittedPowerKw", "'Permitted Power Kw' must be greater than 0.")],
            await ErrorsOfAsync("", 0m));
    }

    [Fact]
    public async Task No_message_repeats_the_submitted_name_or_power()
    {
        string name = new string('Q', 61);

        (string, string)[] errors = await ErrorsOfAsync(name, 987654.12345m);

        Assert.DoesNotContain(errors, error => error.Item2.Contains("QQQ", StringComparison.Ordinal) || error.Item2.Contains("987654", StringComparison.Ordinal));
    }
}
