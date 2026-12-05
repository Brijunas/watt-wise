using NodaTime;
using NodaTime.Text;

using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

/// <summary>
/// Reads and writes the text of the readings' query values: a date (<c>2026-10-25</c>) and a time in UTC (<c>Z</c> or <c>+00:00</c>).
/// The validators and the handlers share it, so a value the validator accepts is the value the handler uses.
/// </summary>
internal static class ReadingQueryText
{
    private const string UtcSuffix = "Z";
    private const string UtcOffsetSuffix = "+00:00";

    public static bool TryParseDate(string? text, out LocalDate date)
    {
        if (text is not null)
        {
            ParseResult<LocalDate> result = LocalDatePattern.Iso.Parse(text);
            if (result.Success)
            {
                date = result.Value;
                return true;
            }
        }

        date = default;
        return false;
    }

    /// <summary>A time that ends in <c>Z</c> or <c>+00:00</c>. Another offset, none, or a decoded space (an unencoded <c>+</c>) is rejected.</summary>
    public static bool TryParseUtcInstant(string? text, out Instant instant)
    {
        if (text is not null
            && (text.EndsWith(UtcSuffix, StringComparison.Ordinal) || text.EndsWith(UtcOffsetSuffix, StringComparison.Ordinal)))
        {
            ParseResult<OffsetDateTime> result = OffsetDateTimePattern.ExtendedIso.Parse(text);
            if (result.Success && result.Value.Offset == Offset.Zero)
            {
                instant = result.Value.ToInstant();
                return true;
            }
        }

        instant = default;
        return false;
    }

    /// <summary>The cursor's text: the instant in UTC with <c>Z</c>, so it needs no URL encoding.</summary>
    public static string FormatCursor(Instant instant)
    {
        return InstantPattern.ExtendedIso.Format(instant);
    }

    /// <summary>The range of two texts that passed <see cref="ReadingRangeRules"/>.</summary>
    public static ReadingRange ParseRange(string? from, string? to)
    {
        TryParseDate(from, out LocalDate fromDate);
        TryParseDate(to, out LocalDate toDate);
        return ReadingRange.Create(fromDate, toDate);
    }

    /// <summary>The energy type of a text that passed validation.</summary>
    public static EnergyType ParseEnergyType(string? text)
    {
        EnergyTypeCodes.TryParse(text, out EnergyType energyType);
        return energyType;
    }
}
