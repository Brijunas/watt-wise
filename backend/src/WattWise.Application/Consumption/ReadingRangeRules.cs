using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using System.Linq.Expressions;

using FluentValidation;

using NodaTime;

using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

/// <summary>The rules of the query values the readings' list and range delete share. Each message names the field, never the submitted value.</summary>
internal static class ReadingRangeRules
{
    private static readonly string DateMessage = string.Create(
        CultureInfo.InvariantCulture, $"'{{PropertyName}}' must be a date like 2026-10-25, in the years {ReadingRange.EarliestDate.Year} to {ReadingRange.LatestDate.Year}.");

    public static IRuleBuilderOptions<T, string?> MustBeEnergyTypeCode<T>(this IRuleBuilder<T, string?> rule)
    {
        return rule
            .Must(text => EnergyTypeCodes.TryParse(text, out _))
            .WithMessage("'{PropertyName}' must be P+ or P- (URL-encoded P%2B).");
    }

    /// <summary>The day rules: each of <paramref name="from"/> and <paramref name="to"/> is a valid date, and together they are ordered and within the span.</summary>
    public static void AddRangeRules<T>(this AbstractValidator<T> validator, Expression<Func<T, string?>> from, Expression<Func<T, string?>> to)
    {
        Func<T, string?> fromValue = from.Compile();
        Func<T, string?> toValue = to.Compile();

        validator.RuleFor(from)
            .Must(IsValidDate)
            .WithMessage(DateMessage);
        validator.RuleFor(to)
            .Must(IsValidDate)
            .WithMessage(DateMessage);
        validator.RuleFor(to)
            .Cascade(CascadeMode.Stop)
            .Must((command, _) => !TryGetDays(fromValue(command), toValue(command), out LocalDate fromDate, out LocalDate toDate) || ReadingRange.IsOrdered(fromDate, toDate))
            .WithMessage("'{PropertyName}' must not be before 'from'.")
            .Must((command, _) => !TryGetDays(fromValue(command), toValue(command), out LocalDate fromDate, out LocalDate toDate)
                || !ReadingRange.IsOrdered(fromDate, toDate)
                || ReadingRange.FitsSpan(fromDate, toDate))
            .WithMessage(string.Create(CultureInfo.InvariantCulture, $"'{{PropertyName}}' must be within {ImportBounds.MaxMonths} months of 'from'."));
    }

    /// <summary>Whether the cursor, when there is one, is a UTC time inside the range. Passes when the range itself is invalid, which its own rules report.</summary>
    public static void AddCursorRule<T>(this AbstractValidator<T> validator, Expression<Func<T, string?>> cursor, Func<T, string?> from, Func<T, string?> to)
    {
        validator.RuleFor(cursor)
            .Must((command, text) =>
            {
                if (text is null || !TryGetRange(from(command), to(command), out ReadingRange? range))
                {
                    return true;
                }

                return ReadingQueryText.TryParseUtcInstant(text, out Instant instant) && instant >= range.FromUtc && instant < range.ToUtc;
            })
            .WithMessage("'{PropertyName}' must be a cursor the list returned for the same range.");
    }

    private static bool IsValidDate(string? text)
    {
        return ReadingQueryText.TryParseDate(text, out LocalDate date) && ReadingRange.IsValidDate(date);
    }

    private static bool TryGetDays(string? from, string? to, out LocalDate fromDate, out LocalDate toDate)
    {
        toDate = default;
        return ReadingQueryText.TryParseDate(from, out fromDate)
            && ReadingRange.IsValidDate(fromDate)
            && ReadingQueryText.TryParseDate(to, out toDate)
            && ReadingRange.IsValidDate(toDate);
    }

    private static bool TryGetRange(string? from, string? to, [NotNullWhen(true)] out ReadingRange? range)
    {
        if (TryGetDays(from, to, out LocalDate fromDate, out LocalDate toDate) && ReadingRange.IsOrdered(fromDate, toDate) && ReadingRange.FitsSpan(fromDate, toDate))
        {
            range = ReadingRange.Create(fromDate, toDate);
            return true;
        }

        range = null;
        return false;
    }
}
