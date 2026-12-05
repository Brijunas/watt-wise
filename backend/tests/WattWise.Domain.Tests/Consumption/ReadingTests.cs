using NodaTime;

using WattWise.Domain.Consumption;

namespace WattWise.Domain.Tests.Consumption;

public class ReadingTests
{
    private static readonly Guid ObjectId = Guid.Parse("00000000-0000-0000-0000-0000000000c1");
    private static readonly Instant Start = Instant.FromUtc(2026, 1, 1, 0, 15);

    private static Reading Create(Guid? objectId = null, Instant? start = null, int minutes = 15, decimal kwh = 1m) =>
        Reading.Create(objectId ?? ObjectId, EnergyType.PMinus, start ?? Start, minutes, kwh, ReadingSource.Manual, ReadingQuality.Estimated);

    [Fact]
    public void Create_keeps_every_value()
    {
        Reading reading = Create(kwh: 0.125m);

        Assert.Equal(
            $"{ObjectId}|PMinus|2026-01-01T00:15:00Z|15|0.125|Manual|Estimated",
            $"{reading.ObjectId}|{reading.EnergyType}|{reading.StartUtc.ToString("uuuu-MM-dd'T'HH:mm:ss'Z'", null)}|{reading.DurationMinutes}|{reading.Kwh}|{reading.Source}|{reading.Quality}");
    }

    [Theory]
    [InlineData("0")]
    [InlineData("999999999.999")]
    [InlineData("1.500")]
    public void Create_accepts_the_bounds_of_kwh(string kwh)
    {
        Assert.Equal(decimal.Parse(kwh, System.Globalization.CultureInfo.InvariantCulture), Create(kwh: decimal.Parse(kwh, System.Globalization.CultureInfo.InvariantCulture)).Kwh);
    }

    [Theory]
    [InlineData("-0.001")]
    [InlineData("1000000000")]
    [InlineData("999999999.9991")]
    [InlineData("0.0001")]
    public void Create_rejects_a_kwh_below_zero_above_the_maximum_or_with_more_than_3_decimals(string kwh)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => Create(kwh: decimal.Parse(kwh, System.Globalization.CultureInfo.InvariantCulture)));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(30)]
    [InlineData(61)]
    public void Create_rejects_a_duration_that_is_not_15_or_60(int minutes)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => Create(start: Instant.FromUtc(2026, 1, 1, 0, 0), minutes: minutes));
    }

    [Fact]
    public void Create_accepts_an_hour_aligned_to_the_hour()
    {
        Assert.Equal(60, Create(start: Instant.FromUtc(2026, 1, 1, 3, 0), minutes: 60).DurationMinutes);
    }

    [Fact]
    public void Create_rejects_an_hour_that_starts_at_a_quarter()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => Create(start: Instant.FromUtc(2026, 1, 1, 3, 15), minutes: 60));
    }

    [Fact]
    public void Create_rejects_a_quarter_that_starts_off_the_quarter_by_a_second()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => Create(start: Instant.FromUtc(2026, 1, 1, 3, 15, 1)));
    }

    [Fact]
    public void Create_rejects_a_start_that_is_off_the_quarter_by_less_than_a_second()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => Create(start: Instant.FromUtc(2026, 1, 1, 3, 15) + Duration.FromMilliseconds(1)));
    }

    [Fact]
    public void Create_rejects_an_empty_object_id()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => Create(objectId: Guid.Empty));
    }

    [Fact]
    public void A_start_before_the_epoch_is_aligned_by_the_same_rule()
    {
        Assert.Equal((true, false), (Reading.IsAligned(Instant.FromUtc(1969, 12, 31, 23, 45), 15), Reading.IsAligned(Instant.FromUtc(1969, 12, 31, 23, 45), 60)));
    }
}
