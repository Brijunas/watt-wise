using FluentValidation;

using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

/// <summary>The input rules of a consumption object's fields, shared by its validators. The messages never repeat the submitted value.</summary>
internal static class ConsumptionObjectRules
{
    public static IRuleBuilderOptions<T, string?> MustBeConsumptionObjectName<T>(this IRuleBuilder<T, string?> rule)
    {
        return rule
            .NotEmpty()
            .Must(name => name is null || name.Trim().Length <= ConsumptionObject.NameMaxLength)
            .WithMessage($"'{{PropertyName}}' must be {ConsumptionObject.NameMaxLength} characters or fewer.");
    }

    public static IRuleBuilderOptions<T, decimal?> MustBePermittedPower<T>(this IRuleBuilder<T, decimal?> rule)
    {
        return rule
            .Must(power => power is null or > 0)
            .WithMessage("'{PropertyName}' must be greater than 0.")
            .Must(power => power is null || power == Math.Round(power.Value, ConsumptionObject.PermittedPowerDecimals))
            .WithMessage($"'{{PropertyName}}' must have at most {ConsumptionObject.PermittedPowerDecimals} decimals.");
    }
}
