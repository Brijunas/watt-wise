using CsCheck;

using NodaTime;

using WattWise.Domain.Consumption;

using static WattWise.Domain.Tests.Consumption.PlanSupport;

namespace WattWise.Domain.Tests.Consumption;

public class ReadingImportPlannerPropertyTests
{
    /// <summary>Stored readings that never overlap: per hour of the first six, nothing, an hour, or some quarters (kWh 0 to 3, some manual).</summary>
    private static List<Reading> RandomStored(Random random)
    {
        List<Reading> stored = [];
        for (int hour = 0; hour < 6; hour++)
        {
            ReadingSource source = random.Next(4) == 0 ? ReadingSource.Manual : ReadingSource.Imported;
            switch (random.Next(3))
            {
                case 1:
                    stored.Add(Hour(At(hour), random.Next(4), source));
                    break;
                case 2:
                    for (int quarter = 0; quarter < 4; quarter++)
                    {
                        if (random.Next(2) == 0)
                        {
                            stored.Add(Quarter(At(hour, quarter * 15), random.Next(4), source));
                        }
                    }

                    break;
            }
        }

        return stored;
    }

    private static ImportSeries RandomSeries(Random random)
    {
        bool quarters = random.Next(2) == 0;
        int slotsPerHour = quarters ? 4 : 1;
        int offset = random.Next(3 * slotsPerHour);
        int count = random.Next(1, 5 * slotsPerHour);
        decimal?[] values = [.. Enumerable.Range(0, count).Select(_ => random.Next(5) == 0 ? (decimal?)null : random.Next(4))];
        if (values.All(value => value is null))
        {
            values[0] = 1m;
        }

        return new ImportSeries(EnergyType.PPlus, quarters ? 15 : 60, At(0) + Duration.FromMinutes(offset * (quarters ? 15 : 60)), values, []);
    }

    [Fact]
    public void The_counts_always_add_up_to_the_slots_of_the_file_that_are_not_null_under_both_policies()
    {
        Gen.Int.Sample(seed =>
        {
            Random random = new(seed);
            List<Reading> stored = RandomStored(random);
            ImportSeries series = RandomSeries(random);
            int slots = series.Values.Count(value => value is not null);

            return new[] { ConflictPolicy.Overwrite, ConflictPolicy.FillMissing }.All(policy =>
            {
                ImportPlan plan = Plan(series, policy, [.. stored]);
                return plan.NewReadings + plan.IdenticalReadings + plan.DifferingReadings == slots && plan.DifferingManualReadings <= plan.DifferingReadings;
            });
        });
    }

    [Fact]
    public void After_an_overwrite_is_applied_the_same_file_is_all_identical_and_writes_nothing()
    {
        Gen.Int.Sample(seed =>
        {
            Random random = new(seed);
            List<Reading> stored = RandomStored(random);
            ImportSeries series = RandomSeries(random);
            int slots = series.Values.Count(value => value is not null);

            ImportPlan first = Plan(series, ConflictPolicy.Overwrite, [.. stored]);
            HashSet<Instant> deleted = [.. first.DeleteStarts];
            List<Reading> after = [.. stored.Where(reading => !deleted.Contains(reading.StartUtc)), .. first.Inserts];
            ImportPlan second = Plan(series, ConflictPolicy.Overwrite, [.. after]);

            return second.IdenticalReadings == slots && second.WrittenReadings == 0 && second.DeleteStarts.Count == 0;
        });
    }
}
