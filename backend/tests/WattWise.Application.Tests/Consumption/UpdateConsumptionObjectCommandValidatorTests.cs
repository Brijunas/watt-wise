using FluentValidation.Results;

using WattWise.Application.Consumption;

namespace WattWise.Application.Tests.Consumption;

/// <summary>The rules are the same as the create validator's (<see cref="CreateConsumptionObjectCommandValidatorTests"/>); each is checked once to prove this validator applies them.</summary>
public class UpdateConsumptionObjectCommandValidatorTests
{
    private static async Task<(string, string)[]> ErrorsOfAsync(string? name, decimal? power)
    {
        ValidationResult result = await new UpdateConsumptionObjectCommandValidator()
            .ValidateAsync(new UpdateConsumptionObjectCommand(Guid.NewGuid(), Guid.NewGuid(), name, power), TestContext.Current.CancellationToken);
        return [.. result.Errors.Select(error => (error.PropertyName, error.ErrorMessage))];
    }

    [Fact]
    public async Task A_name_and_no_power_have_no_errors()
    {
        Assert.Empty(await ErrorsOfAsync("Home", null));
    }

    [Fact]
    public async Task A_missing_name_is_rejected()
    {
        Assert.Equal([("Name", "'Name' must not be empty.")], await ErrorsOfAsync(null, null));
    }

    [Fact]
    public async Task A_name_of_61_characters_is_rejected()
    {
        Assert.Equal([("Name", "'Name' must be 60 characters or fewer.")], await ErrorsOfAsync(new string('a', 61), null));
    }

    [Fact]
    public async Task A_power_of_zero_is_rejected()
    {
        Assert.Equal([("PermittedPowerKw", "'Permitted Power Kw' must be greater than 0.")], await ErrorsOfAsync("Home", 0m));
    }

    [Fact]
    public async Task A_power_with_4_decimals_is_rejected()
    {
        Assert.Equal([("PermittedPowerKw", "'Permitted Power Kw' must have at most 3 decimals.")], await ErrorsOfAsync("Home", 0.0001m));
    }
}
