using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

/// <summary>Turns a reading into the summary the use cases return.</summary>
internal static class ReadingSummaries
{
    public static ReadingSummary From(Reading reading)
    {
        return new ReadingSummary(reading.StartUtc, reading.DurationMinutes, reading.Kwh, reading.Source, reading.Quality);
    }
}
