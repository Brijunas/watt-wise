using WattWise.Domain.Consumption;

using static WattWise.Domain.Tests.Consumption.PlanSupport;

namespace WattWise.Domain.Tests.Consumption;

public class ReadingImportPlannerMixedResolutionTests
{
    // File quarters over a stored hour.
    [Theory]
    [InlineData(ConflictPolicy.Overwrite)]
    [InlineData(ConflictPolicy.FillMissing)]
    public void Quarters_summing_to_the_stored_hour_replace_it_as_identical_whatever_the_policy(ConflictPolicy policy)
    {
        ImportPlan plan = Plan(QuarterSeries(At(0), 0.25m, 0.25m, 0.25m, 0.25m), policy, Hour(At(0), 1m));

        Assert.Equal("0/4/0/0/4 del[00:00] ins[00:00=0.25,00:15=0.25,00:30=0.25,00:45=0.25]", Describe(plan));
    }

    [Fact]
    public void Quarters_summing_differently_under_overwrite_swap_the_hour_for_the_quarters()
    {
        ImportPlan plan = Plan(QuarterSeries(At(0), 0.5m, 0.5m, 0.5m, 0.5m), ConflictPolicy.Overwrite, Hour(At(0), 1m));

        Assert.Equal(
            ("0/0/4/0/4 del[00:00] ins[00:00=0.5,00:15=0.5,00:30=0.5,00:45=0.5]", "PPlus 00:00 60 1->2.0 Imported"),
            (Describe(plan), Samples(plan)));
    }

    [Fact]
    public void Quarters_summing_differently_under_fill_missing_keep_the_hour()
    {
        ImportPlan plan = Plan(QuarterSeries(At(0), 0.5m, 0.5m, 0.5m, 0.5m), ConflictPolicy.FillMissing, Hour(At(0), 1m));

        Assert.Equal("0/0/4/0/0 del[] ins[]", Describe(plan));
    }

    [Fact]
    public void A_series_that_starts_in_the_middle_of_a_stored_hour_compares_its_partial_sum_with_the_hour()
    {
        ImportPlan plan = Plan(QuarterSeries(At(0, 30), 0.25m, 0.25m), ConflictPolicy.FillMissing, Hour(At(0), 0.5m));

        Assert.Equal("0/2/0/0/2 del[00:00] ins[00:30=0.25,00:45=0.25]", Describe(plan));
    }

    [Fact]
    public void A_null_quarter_in_the_group_is_left_out_of_the_sum_and_the_counts()
    {
        ImportPlan plan = Plan(QuarterSeries(At(0), 0.25m, null, 0.25m, 0.25m), ConflictPolicy.FillMissing, Hour(At(0), 0.75m));

        Assert.Equal("0/3/0/0/3 del[00:00] ins[00:00=0.25,00:30=0.25,00:45=0.25]", Describe(plan));
    }

    [Fact]
    public void A_stored_hour_whose_quarters_are_all_null_in_the_file_stays_untouched()
    {
        ImportPlan plan = Plan(QuarterSeries(At(0), null, null, null, null, 1m, 2m), ConflictPolicy.Overwrite, Hour(At(0), 5m));

        Assert.Equal("2/0/0/0/2 del[] ins[01:00=1,01:15=2]", Describe(plan));
    }

    [Fact]
    public void Quarters_over_a_manual_hour_with_equal_sums_are_identical_and_not_manual_edits()
    {
        ImportPlan plan = Plan(QuarterSeries(At(0), 0.25m, 0.25m, 0.25m, 0.25m), ConflictPolicy.Overwrite, Hour(At(0), 1m, ReadingSource.Manual));

        Assert.Equal("0/4/0/0/4 del[00:00] ins[00:00=0.25,00:15=0.25,00:30=0.25,00:45=0.25]", Describe(plan));
    }

    [Fact]
    public void Quarters_over_a_manual_hour_with_different_sums_count_every_quarter_as_a_manual_edit()
    {
        ImportPlan plan = Plan(QuarterSeries(At(0), 1m, 1m, 1m), ConflictPolicy.FillMissing, Hour(At(0), 1m, ReadingSource.Manual));

        Assert.Equal(("0/0/3/3/0 del[] ins[]", "PPlus 00:00 60 1->3 Manual"), (Describe(plan), Samples(plan)));
    }

    [Fact]
    public void A_series_over_two_hours_treats_each_hour_on_its_own()
    {
        ImportPlan plan = Plan(
            QuarterSeries(At(0), 0.25m, 0.25m, 0.25m, 0.25m, 1m, 1m, 1m, 1m), ConflictPolicy.FillMissing, Hour(At(0), 1m));

        Assert.Equal(
            "4/4/0/0/8 del[00:00] ins[00:00=0.25,00:15=0.25,00:30=0.25,00:45=0.25,01:00=1,01:15=1,01:30=1,01:45=1]",
            Describe(plan));
    }

    // File hours over stored quarters.
    [Fact]
    public void An_hour_equal_to_the_sum_of_the_stored_quarters_is_identical_and_the_quarters_stay()
    {
        ImportPlan plan = Plan(
            HourSeries(At(0), 1m), ConflictPolicy.Overwrite, Quarter(At(0), 0.25m), Quarter(At(0, 15), 0.25m), Quarter(At(0, 30), 0.25m), Quarter(At(0, 45), 0.25m));

        Assert.Equal("0/1/0/0/0 del[] ins[]", Describe(plan));
    }

    [Fact]
    public void A_single_stored_quarter_at_the_end_of_the_hour_is_compared_with_the_hour()
    {
        ImportPlan plan = Plan(HourSeries(At(0), 1m), ConflictPolicy.Overwrite, Quarter(At(0, 45), 1m));

        Assert.Equal("0/1/0/0/0 del[] ins[]", Describe(plan));
    }

    [Fact]
    public void An_hour_differing_from_the_stored_quarters_under_overwrite_deletes_them_and_writes_the_hour()
    {
        ImportPlan plan = Plan(HourSeries(At(0), 2m), ConflictPolicy.Overwrite, Quarter(At(0), 0.5m), Quarter(At(0, 45), 0.25m));

        Assert.Equal(
            ("0/0/1/0/1 del[00:00,00:45] ins[00:00=2]", "PPlus 00:00 60 0.75->2 Imported"),
            (Describe(plan), Samples(plan)));
    }

    [Fact]
    public void An_hour_differing_from_the_stored_quarters_under_fill_missing_keeps_them()
    {
        ImportPlan plan = Plan(HourSeries(At(0), 2m), ConflictPolicy.FillMissing, Quarter(At(0), 0.5m), Quarter(At(0, 45), 0.25m));

        Assert.Equal("0/0/1/0/0 del[] ins[]", Describe(plan));
    }

    [Fact]
    public void An_hour_over_stored_quarters_one_of_which_is_manual_counts_as_one_manual_edit()
    {
        ImportPlan plan = Plan(
            HourSeries(At(0), 2m), ConflictPolicy.FillMissing, Quarter(At(0), 0.5m), Quarter(At(0, 15), 0.25m, ReadingSource.Manual));

        Assert.Equal("0/0/1/1/0 del[] ins[]", Describe(plan));
    }

    [Fact]
    public void A_null_hour_leaves_the_stored_quarters_of_that_hour_alone()
    {
        ImportPlan plan = Plan(HourSeries(At(0), null, 3m), ConflictPolicy.Overwrite, Quarter(At(0), 0.5m));

        Assert.Equal("1/0/0/0/1 del[] ins[01:00=3]", Describe(plan));
    }

    [Fact]
    public void A_stored_quarter_of_the_next_hour_does_not_count_towards_this_hour()
    {
        ImportPlan plan = Plan(HourSeries(At(0), 1m), ConflictPolicy.Overwrite, Quarter(At(1), 1m));

        Assert.Equal("1/0/0/0/1 del[] ins[00:00=1]", Describe(plan));
    }
}
