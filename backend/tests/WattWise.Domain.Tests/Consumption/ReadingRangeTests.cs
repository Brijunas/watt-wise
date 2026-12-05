using CsCheck;

using NodaTime;

using WattWise.Domain.Consumption;

namespace WattWise.Domain.Tests.Consumption;

public class ReadingRangeTests
{
    [Fact]
    public void A_winter_day_runs_from_22_00_UTC_the_evening_before_for_24_hours()
    {
        // Vilnius is UTC+2 in January.
        ReadingRange range = ReadingRange.Create(new LocalDate(2026, 1, 15), new LocalDate(2026, 1, 15));

        Assert.Equal((Instant.FromUtc(2026, 1, 14, 22, 0), Instant.FromUtc(2026, 1, 15, 22, 0)), (range.FromUtc, range.ToUtc));
    }

    [Fact]
    public void A_summer_day_runs_from_21_00_UTC_the_evening_before()
    {
        // Vilnius is UTC+3 in July.
        ReadingRange range = ReadingRange.Create(new LocalDate(2026, 7, 1), new LocalDate(2026, 7, 1));

        Assert.Equal((Instant.FromUtc(2026, 6, 30, 21, 0), Instant.FromUtc(2026, 7, 1, 21, 0)), (range.FromUtc, range.ToUtc));
    }

    [Fact]
    public void The_spring_forward_day_2026_03_29_is_23_hours()
    {
        // 2026-03-29 starts at UTC+2 (22:00Z) and the next day at UTC+3 (21:00Z): 23 hours.
        ReadingRange range = ReadingRange.Create(new LocalDate(2026, 3, 29), new LocalDate(2026, 3, 29));

        Assert.Equal((Instant.FromUtc(2026, 3, 28, 22, 0), Instant.FromUtc(2026, 3, 29, 21, 0)), (range.FromUtc, range.ToUtc));
    }

    [Fact]
    public void The_fall_back_day_2026_10_25_is_25_hours()
    {
        // 2026-10-25 starts at UTC+3 (21:00Z) and the next day at UTC+2 (22:00Z): 25 hours.
        ReadingRange range = ReadingRange.Create(new LocalDate(2026, 10, 25), new LocalDate(2026, 10, 25));

        Assert.Equal((Instant.FromUtc(2026, 10, 24, 21, 0), Instant.FromUtc(2026, 10, 25, 22, 0)), (range.FromUtc, range.ToUtc));
    }

    [Fact]
    public void Several_days_end_at_the_start_of_the_day_after_the_last()
    {
        ReadingRange range = ReadingRange.Create(new LocalDate(2026, 10, 24), new LocalDate(2026, 10, 26));

        Assert.Equal((Instant.FromUtc(2026, 10, 23, 21, 0), Instant.FromUtc(2026, 10, 26, 22, 0)), (range.FromUtc, range.ToUtc));
    }

    [Fact]
    public void The_earliest_day_starts_before_the_start_of_year_1_UTC_because_Vilnius_is_ahead_of_UTC()
    {
        // Vilnius mean time before 1880 is UTC+01:41:16, so local midnight is 01:41:16 earlier in UTC.
        ReadingRange range = ReadingRange.Create(ReadingRange.EarliestDate, ReadingRange.EarliestDate);

        Assert.Equal((Instant.FromUtc(0, 12, 31, 22, 18, 44), Instant.FromUtc(1, 1, 1, 22, 18, 44)), (range.FromUtc, range.ToUtc));
    }

    [Theory]
    [InlineData(1, 1, 1, 0, 0, 0, true)]
    [InlineData(1, 1, 1, 0, 0, -1, false)]
    [InlineData(9000, 12, 31, 21, 45, 0, true)]
    [InlineData(9000, 12, 31, 22, 0, 0, false)]
    [InlineData(2026, 6, 15, 12, 0, 0, true)]
    public void A_start_is_valid_from_the_start_of_year_1_UTC_to_the_Vilnius_start_of_the_day_after_9000_12_31(int year, int month, int day, int hour, int minute, int tickOffset, bool expected)
    {
        // The latest valid start is 9000-12-31T21:45Z: the Vilnius start of 9001-01-01 is 9000-12-31T22:00Z (UTC+2).
        Instant start = Instant.FromUtc(year, month, day, hour, minute) + Duration.FromTicks(tickOffset);

        Assert.Equal(expected, ReadingRange.IsValidStart(start));
    }

    [Fact]
    public void The_latest_day_ends_on_the_first_of_January_9001()
    {
        ReadingRange range = ReadingRange.Create(ReadingRange.LatestDate, ReadingRange.LatestDate);

        Assert.Equal(Instant.FromUtc(9000, 12, 31, 22, 0), range.ToUtc);
    }

    [Theory]
    [InlineData(1, 1, 1, true)]
    [InlineData(2026, 6, 15, true)]
    [InlineData(9000, 12, 31, true)]
    [InlineData(9001, 1, 1, false)]
    [InlineData(0, 12, 31, false)]
    public void A_date_is_valid_from_year_1_to_the_end_of_year_9000(int year, int month, int day, bool expected)
    {
        Assert.Equal(expected, ReadingRange.IsValidDate(new LocalDate(year, month, day)));
    }

    [Theory]
    [InlineData(2026, 1, 1, 2026, 1, 1, true)]
    [InlineData(2026, 1, 1, 2026, 1, 2, true)]
    [InlineData(2026, 1, 2, 2026, 1, 1, false)]
    [InlineData(2026, 2, 1, 2026, 1, 31, false)]
    public void A_range_is_ordered_when_from_is_not_after_to(int fromYear, int fromMonth, int fromDay, int toYear, int toMonth, int toDay, bool expected)
    {
        Assert.Equal(expected, ReadingRange.IsOrdered(new LocalDate(fromYear, fromMonth, fromDay), new LocalDate(toYear, toMonth, toDay)));
    }

    [Theory]
    [InlineData(2026, 1, 1, 2029, 1, 31, true)]
    [InlineData(2026, 1, 1, 2029, 2, 1, false)]
    [InlineData(2026, 1, 31, 2029, 2, 27, true)]
    [InlineData(2026, 1, 31, 2029, 2, 28, false)]
    [InlineData(2026, 5, 10, 2026, 5, 10, true)]
    public void The_day_after_to_may_be_at_most_37_months_after_from(int fromYear, int fromMonth, int fromDay, int toYear, int toMonth, int toDay, bool expected)
    {
        // From 2026-01-01 the 37 months end on 2029-02-01, so the last day may be 2029-01-31; from 2026-01-31 they end on 2029-02-28.
        Assert.Equal(expected, ReadingRange.FitsSpan(new LocalDate(fromYear, fromMonth, fromDay), new LocalDate(toYear, toMonth, toDay)));
    }

    [Theory]
    [InlineData(2026, 1, 2, 2026, 1, 1)]
    [InlineData(2026, 1, 1, 2029, 2, 1)]
    [InlineData(0, 12, 31, 1, 1, 1)]
    [InlineData(9000, 12, 31, 9001, 1, 1)]
    public void Create_throws_for_days_that_are_unordered_too_far_apart_or_outside_the_years(int fromYear, int fromMonth, int fromDay, int toYear, int toMonth, int toDay)
    {
        Assert.Throws<ArgumentOutOfRangeException>(
            () => ReadingRange.Create(new LocalDate(fromYear, fromMonth, fromDay), new LocalDate(toYear, toMonth, toDay)));
    }

    [Fact]
    public void Any_range_of_recent_days_starts_and_ends_on_a_Vilnius_midnight_on_a_whole_UTC_hour_and_lasts_the_days_give_or_take_the_clock_change()
    {
        DateTimeZone vilnius = DateTimeZoneProviders.Tzdb["Europe/Vilnius"];
        LocalDate origin = new(2000, 1, 1);
        Gen.Select(Gen.Int[0, 36524], Gen.Int[0, 400]).Sample(pair =>
        {
            LocalDate from = origin.PlusDays(pair.Item1);
            LocalDate to = from.PlusDays(pair.Item2);
            ReadingRange range = ReadingRange.Create(from, to);
            long hours = (long)(range.ToUtc - range.FromUtc).TotalHours;
            int expected = (pair.Item2 + 1) * 24;
            bool wholeHours = (range.ToUtc - range.FromUtc).TotalHours == hours && range.FromUtc.ToUnixTimeTicks() % NodaConstants.TicksPerHour == 0;
            return wholeHours
                && hours >= expected - 2
                && hours <= expected + 2
                && range.FromUtc.InZone(vilnius).LocalDateTime == from.AtMidnight()
                && range.ToUtc.InZone(vilnius).LocalDateTime == to.PlusDays(1).AtMidnight();
        });
    }
}
