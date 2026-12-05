using NodaTime;

using WattWise.Domain.Consumption;

using static WattWise.Domain.Tests.Consumption.PlanSupport;

namespace WattWise.Domain.Tests.Consumption;

public class ReadingImportPlannerSameResolutionTests
{
    [Fact]
    public void Quarters_with_nothing_stored_are_all_new_and_written()
    {
        ImportPlan plan = Plan(QuarterSeries(At(0), 1m, 2m), ConflictPolicy.Overwrite);

        Assert.Equal("2/0/0/0/2 del[] ins[00:00=1,00:15=2]", Describe(plan));
    }

    [Fact]
    public void Hours_with_nothing_stored_are_all_new_and_written()
    {
        ImportPlan plan = Plan(HourSeries(At(0), 1m, 2m), ConflictPolicy.FillMissing);

        Assert.Equal("2/0/0/0/2 del[] ins[00:00=1,01:00=2]", Describe(plan));
    }

    [Fact]
    public void Equal_quarters_are_identical_and_nothing_is_written()
    {
        ImportPlan plan = Plan(QuarterSeries(At(0), 1m, 2m), ConflictPolicy.Overwrite, Quarter(At(0), 1m), Quarter(At(0, 15), 2m));

        Assert.Equal("0/2/0/0/0 del[] ins[]", Describe(plan));
    }

    [Fact]
    public void Kwh_equal_by_value_with_other_trailing_zeros_is_identical()
    {
        ImportPlan plan = Plan(QuarterSeries(At(0), 1.5m), ConflictPolicy.Overwrite, Quarter(At(0), 1.500m));

        Assert.Equal("0/1/0/0/0 del[] ins[]", Describe(plan));
    }

    [Fact]
    public void A_differing_quarter_under_overwrite_is_deleted_and_written_again()
    {
        ImportPlan plan = Plan(QuarterSeries(At(0), 2m), ConflictPolicy.Overwrite, Quarter(At(0), 1m));

        Assert.Equal("0/0/1/0/1 del[00:00] ins[00:00=2]", Describe(plan));
    }

    [Fact]
    public void A_differing_quarter_under_fill_missing_is_counted_and_kept()
    {
        ImportPlan plan = Plan(QuarterSeries(At(0), 2m), ConflictPolicy.FillMissing, Quarter(At(0), 1m));

        Assert.Equal("0/0/1/0/0 del[] ins[]", Describe(plan));
    }

    [Fact]
    public void A_differing_hour_under_overwrite_is_replaced()
    {
        ImportPlan plan = Plan(HourSeries(At(1), 2m), ConflictPolicy.Overwrite, Hour(At(1), 1m));

        Assert.Equal("0/0/1/0/1 del[01:00] ins[01:00=2]", Describe(plan));
    }

    [Fact]
    public void A_differing_hour_under_fill_missing_is_kept()
    {
        ImportPlan plan = Plan(HourSeries(At(1), 2m), ConflictPolicy.FillMissing, Hour(At(1), 1m));

        Assert.Equal("0/0/1/0/0 del[] ins[]", Describe(plan));
    }

    [Fact]
    public void Fill_missing_writes_the_new_slots_and_keeps_the_differing_and_identical_ones()
    {
        ImportPlan plan = Plan(
            QuarterSeries(At(0), 1m, 5m, 3m), ConflictPolicy.FillMissing, Quarter(At(0), 1m), Quarter(At(0, 15), 2m));

        Assert.Equal("1/1/1/0/1 del[] ins[00:30=3]", Describe(plan));
    }

    [Fact]
    public void A_null_slot_counts_as_nothing_and_the_stored_reading_in_it_stays()
    {
        ImportPlan plan = Plan(QuarterSeries(At(0), null, 2m), ConflictPolicy.Overwrite, Quarter(At(0), 9m));

        Assert.Equal("1/0/0/0/1 del[] ins[00:15=2]", Describe(plan));
    }

    [Fact]
    public void The_October_ESO_shape_with_a_null_at_0000Z_writes_no_reading_at_0000Z()
    {
        // ESO has no row for 03:00+03:00 (= 00:00Z); its energy is in the 03:00+02:00 row (= 01:00Z), merged. Hourly from 2026-10-24T23:00Z.
        ImportSeries series = new(EnergyType.PPlus, 60, Instant.FromUtc(2026, 10, 24, 23, 0), [1m, null, 2.5m], []);

        Assert.Equal("2/0/0/0/2 del[] ins[23:00=1,01:00=2.5]", Describe(Plan(series, ConflictPolicy.Overwrite)));
    }

    [Fact]
    public void An_estimated_index_gives_the_reading_the_estimated_quality()
    {
        ImportSeries series = new(EnergyType.PPlus, 15, At(0), [1m, 2m], [1]);

        Assert.Equal("2/0/0/0/2 del[] ins[00:00=1,00:15=2e]", Describe(Plan(series, ConflictPolicy.Overwrite)));
    }

    [Fact]
    public void Written_readings_are_imported_and_belong_to_the_object_and_the_energy_type()
    {
        ImportSeries series = new(EnergyType.PMinus, 15, At(0), [2m], []);
        ImportPlan plan = Plan(series, ConflictPolicy.Overwrite, Quarter(At(0), 1m, ReadingSource.Manual, EnergyType.PMinus));

        Reading written = Assert.Single(plan.Inserts);
        Assert.Equal(
            $"{ObjectId}|PMinus|Imported|15|2",
            $"{written.ObjectId}|{written.EnergyType}|{written.Source}|{written.DurationMinutes}|{written.Kwh}");
    }

    [Fact]
    public void Stored_readings_of_the_other_energy_type_are_ignored()
    {
        ImportPlan plan = Plan(QuarterSeries(At(0), 1m), ConflictPolicy.Overwrite, Quarter(At(0), 9m, energyType: EnergyType.PMinus));

        Assert.Equal("1/0/0/0/1 del[] ins[00:00=1]", Describe(plan));
    }

    [Fact]
    public void A_differing_manual_reading_counts_as_a_manual_edit_and_its_sample_says_manual()
    {
        ImportPlan plan = Plan(QuarterSeries(At(0), 2m, 3m), ConflictPolicy.FillMissing, Quarter(At(0), 1m, ReadingSource.Manual), Quarter(At(0, 15), 1m));

        Assert.Equal(
            ("0/0/2/1/0 del[] ins[]", "PPlus 00:00 15 1->2 Manual;PPlus 00:15 15 1->3 Imported"),
            (Describe(plan), Samples(plan)));
    }

    [Fact]
    public void An_identical_manual_reading_is_not_counted_as_a_manual_edit()
    {
        ImportPlan plan = Plan(QuarterSeries(At(0), 1m), ConflictPolicy.Overwrite, Quarter(At(0), 1m, ReadingSource.Manual));

        Assert.Equal("0/1/0/0/0 del[] ins[]", Describe(plan));
    }

    [Fact]
    public void Six_differing_readings_are_all_counted_but_only_the_first_five_in_time_order_are_samples()
    {
        ImportPlan plan = Plan(
            QuarterSeries(At(0), 2m, 2m, 2m, 2m, 2m, 2m),
            ConflictPolicy.FillMissing,
            Quarter(At(0), 1m),
            Quarter(At(0, 15), 1m),
            Quarter(At(0, 30), 1m),
            Quarter(At(0, 45), 1m),
            Quarter(At(1), 1m),
            Quarter(At(1, 15), 1m));

        Assert.Equal(
            ("0/0/6/0/0 del[] ins[]", "PPlus 00:00 15 1->2 Imported;PPlus 00:15 15 1->2 Imported;PPlus 00:30 15 1->2 Imported;PPlus 00:45 15 1->2 Imported;PPlus 01:00 15 1->2 Imported"),
            (Describe(plan), Samples(plan)));
    }

    [Fact]
    public void Exactly_five_differing_readings_give_five_samples()
    {
        ImportPlan plan = Plan(
            QuarterSeries(At(0), 2m, 2m, 2m, 2m, 2m),
            ConflictPolicy.FillMissing,
            Quarter(At(0), 1m),
            Quarter(At(0, 15), 1m),
            Quarter(At(0, 30), 1m),
            Quarter(At(0, 45), 1m),
            Quarter(At(1), 1m));

        Assert.Equal(5, plan.Samples.Count);
    }

    [Fact]
    public void A_sample_of_a_differing_hour_has_a_60_minute_slot()
    {
        ImportPlan plan = Plan(HourSeries(At(2), 4m), ConflictPolicy.FillMissing, Hour(At(2), 3m));

        Assert.Equal("PPlus 02:00 60 3->4 Imported", Samples(plan));
    }
}
