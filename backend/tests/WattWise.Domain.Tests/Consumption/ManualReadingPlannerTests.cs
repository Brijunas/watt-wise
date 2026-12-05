using System.Globalization;

using NodaTime;

using WattWise.Domain.Consumption;

using static WattWise.Domain.Tests.Consumption.PlanSupport;

namespace WattWise.Domain.Tests.Consumption;

public class ManualReadingPlannerTests
{
    /// <summary>A plan on one line: <c>outcome del[starts] ins[start/minutes=kWh source quality]</c>, <c>ins[]</c> when nothing is written.</summary>
    private static string Describe(ManualReadingPlan plan) =>
        $"{plan.Outcome} del[{string.Join(",", plan.DeleteStarts.Select(Time))}] ins["
        + (plan.Insert is { } insert
            ? $"{Time(insert.StartUtc)}/{insert.DurationMinutes}={insert.Kwh.ToString(CultureInfo.InvariantCulture)} {insert.Source} {insert.Quality} {insert.EnergyType} {insert.ObjectId}"
            : string.Empty)
        + "]";

    private static ManualReadingPlan PlanAdd(Instant start, int resolution, decimal kwh, ConflictPolicy policy, params Reading[] stored) =>
        ManualReadingPlanner.PlanAdd(ObjectId, EnergyType.PMinus, start, resolution, kwh, policy, stored);

    private const string Written = "Manual Measured PMinus 00000000-0000-0000-0000-0000000000c1";

    [Theory]
    [InlineData(ConflictPolicy.Overwrite)]
    [InlineData(ConflictPolicy.FillMissing)]
    public void With_nothing_stored_the_reading_is_added_under_both_policies_as_manual_and_measured(ConflictPolicy policy)
    {
        ManualReadingPlan plan = PlanAdd(At(0, 15), 15, 1.25m, policy);

        Assert.Equal($"Added del[] ins[00:15/15=1.25 {Written}]", Describe(plan));
    }

    [Fact]
    public void Overwrite_replaces_the_stored_hour_of_the_same_slot_even_when_the_kWh_is_equal()
    {
        ManualReadingPlan plan = PlanAdd(At(0), 60, 3m, ConflictPolicy.Overwrite, Hour(At(0), 3m, ReadingSource.Imported, EnergyType.PMinus));

        Assert.Equal($"Replaced del[00:00] ins[00:00/60=3 {Written}]", Describe(plan));
    }

    [Fact]
    public void Overwrite_replaces_the_stored_quarter_of_the_same_slot_even_when_the_kWh_is_equal()
    {
        ManualReadingPlan plan = PlanAdd(At(0), 15, 3m, ConflictPolicy.Overwrite, Quarter(At(0), 3m, ReadingSource.Imported, EnergyType.PMinus));

        Assert.Equal($"Replaced del[00:00] ins[00:00/15=3 {Written}]", Describe(plan));
    }

    [Fact]
    public void Fill_missing_keeps_the_stored_reading_of_the_same_slot_and_writes_nothing()
    {
        ManualReadingPlan plan = PlanAdd(At(0), 15, 9m, ConflictPolicy.FillMissing, Quarter(At(0), 3m, ReadingSource.Imported, EnergyType.PMinus));

        Assert.Equal("Unchanged del[] ins[]", Describe(plan));
    }

    [Fact]
    public void Overwrite_of_a_quarter_inside_a_stored_hour_deletes_the_hour_and_writes_the_quarter()
    {
        ManualReadingPlan plan = PlanAdd(At(1, 30), 15, 0.5m, ConflictPolicy.Overwrite, Hour(At(1), 2m, ReadingSource.Imported, EnergyType.PMinus));

        Assert.Equal($"Replaced del[01:00] ins[01:30/15=0.5 {Written}]", Describe(plan));
    }

    [Fact]
    public void Fill_missing_of_a_quarter_inside_a_stored_hour_writes_nothing()
    {
        ManualReadingPlan plan = PlanAdd(At(1, 30), 15, 0.5m, ConflictPolicy.FillMissing, Hour(At(1), 2m, ReadingSource.Imported, EnergyType.PMinus));

        Assert.Equal("Unchanged del[] ins[]", Describe(plan));
    }

    [Theory]
    [InlineData(1, "01:15")]
    [InlineData(2, "01:15,01:30")]
    [InlineData(4, "01:00,01:15,01:30,01:45")]
    public void Overwrite_of_an_hour_over_stored_quarters_deletes_each_of_them_and_writes_the_hour(int quarters, string deleted)
    {
        Reading[] stored = deleted.Split(',')
            .Select(time => Quarter(At(1, int.Parse(time[3..], CultureInfo.InvariantCulture)), 1m, ReadingSource.Manual, EnergyType.PMinus))
            .ToArray();
        Assert.Equal(quarters, stored.Length);

        ManualReadingPlan plan = PlanAdd(At(1), 60, 4m, ConflictPolicy.Overwrite, stored);

        Assert.Equal($"Replaced del[{deleted}] ins[01:00/60=4 {Written}]", Describe(plan));
    }

    [Theory]
    [InlineData(1)]
    [InlineData(4)]
    public void Fill_missing_of_an_hour_over_stored_quarters_writes_nothing(int quarters)
    {
        Reading[] stored = Enumerable.Range(0, quarters)
            .Select(quarter => Quarter(At(1, quarter * 15), 1m, ReadingSource.Imported, EnergyType.PMinus))
            .ToArray();

        ManualReadingPlan plan = PlanAdd(At(1), 60, 4m, ConflictPolicy.FillMissing, stored);

        Assert.Equal("Unchanged del[] ins[]", Describe(plan));
    }

    [Fact]
    public void A_plan_prints_no_kWh()
    {
        ManualReadingPlan plan = PlanAdd(At(0), 15, 123456.789m, ConflictPolicy.Overwrite);

        Assert.Equal("ManualReadingPlan { Outcome = Added, Deletes = 0, Insert = True }", plan.ToString());
    }
}
