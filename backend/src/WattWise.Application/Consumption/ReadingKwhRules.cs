using System.Globalization;

using FluentValidation;

using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

/// <summary>The rules of one reading's kWh, shared by the add and the edit. Each message names the field, never the value.</summary>
internal static class ReadingKwhRules
{
    public static IRuleBuilderOptions<T, decimal> MustBeValidKwh<T>(this IRuleBuilderInitial<T, decimal> rule)
    {
        return rule
            .Cascade(CascadeMode.Stop)
            .Must(kwh => kwh >= 0)
            .WithMessage("'{PropertyName}' must not be negative.")
            .Must(kwh => kwh <= Reading.MaxKwh)
            .WithMessage(string.Create(CultureInfo.InvariantCulture, $"'{{PropertyName}}' must not be above {Reading.MaxKwh}."))
            .Must(kwh => kwh == Math.Round(kwh, Reading.KwhDecimals))
            .WithMessage(string.Create(CultureInfo.InvariantCulture, $"'{{PropertyName}}' must not have more than {Reading.KwhDecimals} decimals."));
    }
}
