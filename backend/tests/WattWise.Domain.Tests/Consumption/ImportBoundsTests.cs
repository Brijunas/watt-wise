using NodaTime;

using WattWise.Domain.Consumption;

namespace WattWise.Domain.Tests.Consumption;

public class ImportBoundsTests
{
    [Fact]
    public void The_latest_end_is_37_calendar_months_after_the_start()
    {
        Assert.Equal(Instant.FromUtc(2029, 2, 1, 0, 0), ImportBounds.LatestEnd(Instant.FromUtc(2026, 1, 1, 0, 0)));
    }

    [Fact]
    public void The_latest_end_of_a_start_on_the_31st_is_clamped_to_the_end_of_the_shorter_month()
    {
        Assert.Equal(Instant.FromUtc(2029, 2, 28, 12, 15), ImportBounds.LatestEnd(Instant.FromUtc(2026, 1, 31, 12, 15)));
    }

    [Fact]
    public void A_start_at_the_latest_start_still_has_a_latest_end_that_does_not_overflow()
    {
        Assert.True(ImportBounds.LatestEnd(ImportBounds.LatestStart) > ImportBounds.LatestStart);
    }
}
