using WattWise.Domain.Consumption;

namespace WattWise.Infrastructure.Persistence;

/// <summary>The text the readings table stores for its enum columns. EF's converters and the bulk insert both use it, so they can't differ.</summary>
internal static class ReadingColumnText
{
    public static string Source(ReadingSource source)
    {
        return source.ToString().ToLowerInvariant();
    }

    public static ReadingSource ParseSource(string text)
    {
        return Enum.Parse<ReadingSource>(text, ignoreCase: true);
    }

    public static string Quality(ReadingQuality quality)
    {
        return quality.ToString().ToLowerInvariant();
    }

    public static ReadingQuality ParseQuality(string text)
    {
        return Enum.Parse<ReadingQuality>(text, ignoreCase: true);
    }

    public static EnergyType ParseEnergyType(string text)
    {
        return EnergyTypeCodes.TryParse(text, out EnergyType energyType)
            ? energyType
            : throw new InvalidOperationException("The stored energy type is not known.");
    }
}
