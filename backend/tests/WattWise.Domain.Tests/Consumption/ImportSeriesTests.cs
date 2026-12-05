using NodaTime;

using WattWise.Domain.Consumption;

namespace WattWise.Domain.Tests.Consumption;

public class ImportSeriesTests
{
    private static string Utc(Instant instant) => instant.ToString("uuuu-MM-dd'T'HH:mm'Z'", null);

    private static ImportSeries Quarters(Instant start, int count) =>
        new(EnergyType.PPlus, 15, start, [.. Enumerable.Repeat((decimal?)1m, count)], []);

    [Fact]
    public void A_23_hour_day_of_92_quarters_from_the_Vilnius_midnight_ends_at_the_next_Vilnius_midnight()
    {
        // Vilnius 2026-03-29 is 23 hours long: 00:00+02:00 = 2026-03-28T22:00Z to 00:00+03:00 = 2026-03-29T21:00Z.
        ImportSeries series = Quarters(Instant.FromUtc(2026, 3, 28, 22, 0), 92);

        Assert.Equal(
            ("2026-03-28T22:00Z", "2026-03-29T00:45Z", "2026-03-29T01:00Z", "2026-03-29T20:45Z", "2026-03-29T21:00Z"),
            (Utc(series.SlotStart(0)), Utc(series.SlotStart(11)), Utc(series.SlotStart(12)), Utc(series.SlotStart(91)), Utc(series.End)));
    }

    [Fact]
    public void A_25_hour_day_of_100_quarters_from_the_Vilnius_midnight_ends_at_the_next_Vilnius_midnight()
    {
        // Vilnius 2026-10-25 is 25 hours long: 00:00+03:00 = 2026-10-24T21:00Z to 00:00+02:00 = 2026-10-25T22:00Z.
        ImportSeries series = Quarters(Instant.FromUtc(2026, 10, 24, 21, 0), 100);

        Assert.Equal(
            ("2026-10-24T21:00Z", "2026-10-25T21:45Z", "2026-10-25T22:00Z"),
            (Utc(series.SlotStart(0)), Utc(series.SlotStart(99)), Utc(series.End)));
    }

    [Fact]
    public void Hourly_slots_step_by_60_minutes()
    {
        ImportSeries series = new(EnergyType.PMinus, 60, Instant.FromUtc(2026, 10, 24, 21, 0), [1m, 2m, 3m], []);

        Assert.Equal(("2026-10-24T23:00Z", "2026-10-25T00:00Z"), (Utc(series.SlotStart(2)), Utc(series.End)));
    }

    [Fact]
    public void Slot_100000_of_a_quarter_series_starts_1041_days_and_16_hours_after_the_start()
    {
        // 100000 x 15 min = 1,500,000 min = 1041 d 16 h; 2026-01-01 + 1041 d = 2028-11-07 (2028 is a leap year).
        ImportSeries series = Quarters(Instant.FromUtc(2026, 1, 1, 0, 0), 1);

        Assert.Equal("2028-11-07T16:00Z", Utc(series.SlotStart(100000)));
    }

    [Fact]
    public void The_text_form_never_shows_the_values()
    {
        ImportSeries series = new(EnergyType.PPlus, 15, Instant.FromUtc(2026, 1, 1, 0, 0), [123456.789m], []);

        Assert.Equal("ImportSeries { EnergyType = PPlus, ResolutionMinutes = 15, Slots = 1 }", series.ToString());
    }
}
