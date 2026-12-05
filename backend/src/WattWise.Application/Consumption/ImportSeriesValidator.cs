using System.Globalization;

using FluentValidation;

using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

/// <summary>The rules of one import series. A rule that needs a valid resolution or start passes when that one is invalid, which its own rule reports.</summary>
internal sealed class ImportSeriesValidator : AbstractValidator<ImportSeries>
{
    public ImportSeriesValidator()
    {
        RuleFor(series => series.EnergyType)
            .IsInEnum()
            .WithMessage("'{PropertyName}' is not a known energy type.");
        RuleFor(series => series.ResolutionMinutes)
            .Must(Reading.IsValidDuration)
            .WithMessage("'{PropertyName}' must be 15 or 60.");
        RuleFor(series => series.StartUtc)
            .Must((series, start) => !HasValidResolution(series) || (start <= ImportBounds.LatestStart && Reading.IsAligned(start, series.ResolutionMinutes)))
            .WithMessage("'{PropertyName}' must be a valid time aligned to the resolution.");

        RuleFor(series => series.Values)
            .Must(values => values.Count > 0)
            .WithMessage("'{PropertyName}' must hold at least one value.")
            .Must(values => values.Count == 0 || values.Any(value => value is not null))
            .WithMessage("'{PropertyName}' must hold at least one value that is not null.")
            .Must(values => values.All(value => value is null or >= 0))
            .WithMessage("'{PropertyName}' must not hold a negative value.")
            .Must(values => values.All(value => value is null or <= Reading.MaxKwh))
            .WithMessage(string.Create(CultureInfo.InvariantCulture, $"'{{PropertyName}}' must not hold a value above {Reading.MaxKwh}."))
            .Must(values => values.All(value => value is null || value == Math.Round(value.Value, Reading.KwhDecimals)))
            .WithMessage(string.Create(CultureInfo.InvariantCulture, $"'{{PropertyName}}' must not hold a value with more than {Reading.KwhDecimals} decimals."))
            .Must(FitsSpan)
            .WithMessage(string.Create(CultureInfo.InvariantCulture, $"'{{PropertyName}}' must span at most {ImportBounds.MaxMonths} months."));

        RuleFor(series => series.Estimated)
            .Must((series, estimated) => AreEstimatedValid(series, estimated))
            .WithMessage("'{PropertyName}' must be ascending indexes of values that are not null.");
    }

    private static bool HasValidResolution(ImportSeries series)
    {
        return Reading.IsValidDuration(series.ResolutionMinutes);
    }

    private static bool FitsSpan(ImportSeries series, IReadOnlyList<decimal?> values)
    {
        if (values.Count > ImportBounds.MaxSlots)
        {
            return false;
        }

        if (!HasValidResolution(series) || series.StartUtc > ImportBounds.LatestStart)
        {
            return true;
        }

        return series.End <= ImportBounds.LatestEnd(series.StartUtc);
    }

    private static bool AreEstimatedValid(ImportSeries series, IReadOnlyList<int> estimated)
    {
        int previous = -1;
        foreach (int index in estimated)
        {
            if (index <= previous || index >= series.Values.Count || series.Values[index] is null)
            {
                return false;
            }

            previous = index;
        }

        return true;
    }
}
