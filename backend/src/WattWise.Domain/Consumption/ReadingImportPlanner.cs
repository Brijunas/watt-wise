using NodaTime;

namespace WattWise.Domain.Consumption;

/// <summary>
/// Compares one import series with the readings already stored and says what importing it would do. Pure: the dry run and the
/// commit both use it, and so can any later feature that writes readings in bulk. The rules are "Conflict rules" in consumption.md.
/// </summary>
public static class ReadingImportPlanner
{
    /// <summary>The most differing groups a plan keeps as samples.</summary>
    public const int MaxSamples = 5;

    private const long HourTicks = Reading.HourMinutes * NodaConstants.TicksPerMinute;

    /// <summary>Plans the import of <paramref name="series"/>. The series is valid (the command's validator checked it).</summary>
    /// <param name="objectId">The consumption object the readings belong to.</param>
    /// <param name="series">The file's readings.</param>
    /// <param name="storedOverlapping">The stored readings of the same energy type that overlap the series, any resolution; others in the list are ignored.</param>
    /// <param name="policy">What to do with a differing stored reading.</param>
    public static ImportPlan Plan(Guid objectId, ImportSeries series, IReadOnlyCollection<Reading> storedOverlapping, ConflictPolicy policy)
    {
        Dictionary<Instant, Reading> stored = storedOverlapping
            .Where(reading => reading.EnergyType == series.EnergyType)
            .ToDictionary(reading => reading.StartUtc);
        Planner planner = new(objectId, series, stored, policy);
        if (series.ResolutionMinutes == Reading.QuarterMinutes)
        {
            planner.PlanQuarters();
        }
        else
        {
            planner.PlanHours();
        }

        return planner.ToPlan();
    }

    private static Instant FloorToHour(Instant instant)
    {
        long ticks = instant.ToUnixTimeTicks();
        return Instant.FromUnixTimeTicks(ticks - (((ticks % HourTicks) + HourTicks) % HourTicks));
    }

    private sealed class Planner(Guid objectId, ImportSeries series, Dictionary<Instant, Reading> stored, ConflictPolicy policy)
    {
        private readonly HashSet<int> _estimated = [.. series.Estimated];
        private readonly List<ImportSample> _samples = [];
        private readonly List<Instant> _deletes = [];
        private readonly List<Reading> _inserts = [];
        private int _new;
        private int _identical;
        private int _differing;
        private int _differingManual;

        private bool Overwrites => policy == ConflictPolicy.Overwrite;

        public ImportPlan ToPlan()
        {
            return new ImportPlan(_new, _identical, _differing, _differingManual, _samples, _deletes, _inserts);
        }

        /// <summary>File quarters: each hour's quarters are compared with a stored hour as a group, else one by one with stored quarters.</summary>
        public void PlanQuarters()
        {
            int index = 0;
            while (index < series.Values.Count)
            {
                Instant hourStart = FloorToHour(series.SlotStart(index));
                List<int> group = [];
                while (index < series.Values.Count && FloorToHour(series.SlotStart(index)) == hourStart)
                {
                    if (series.Values[index] is not null)
                    {
                        group.Add(index);
                    }

                    index++;
                }

                if (group.Count > 0)
                {
                    PlanQuarterGroup(hourStart, group);
                }
            }
        }

        /// <summary>File hours: each is compared with the stored hour, else with the sum of the stored quarters in it.</summary>
        public void PlanHours()
        {
            for (int index = 0; index < series.Values.Count; index++)
            {
                decimal? value = series.Values[index];
                if (value is null)
                {
                    continue;
                }

                decimal fileKwh = value.Value;
                Instant start = series.SlotStart(index);
                if (stored.TryGetValue(start, out Reading? hour) && hour.DurationMinutes == Reading.HourMinutes)
                {
                    PlanSameSlot(index, start, hour, fileKwh);
                    continue;
                }

                List<Reading> quarters = [];
                for (int quarter = 0; quarter < Reading.HourMinutes / Reading.QuarterMinutes; quarter++)
                {
                    if (stored.TryGetValue(start + Duration.FromMinutes(quarter * Reading.QuarterMinutes), out Reading? found)
                        && found.DurationMinutes == Reading.QuarterMinutes)
                    {
                        quarters.Add(found);
                    }
                }

                if (quarters.Count == 0)
                {
                    _new++;
                    Insert(index);
                    continue;
                }

                // Finer wins: an hour equal to the stored quarters' sum leaves them alone.
                decimal storedSum = quarters.Sum(reading => reading.Kwh);
                if (storedSum == fileKwh)
                {
                    _identical++;
                    continue;
                }

                Differ(1, quarters, start, Reading.HourMinutes, storedSum, fileKwh);
                if (Overwrites)
                {
                    _deletes.AddRange(quarters.Select(reading => reading.StartUtc));
                    Insert(index);
                }
            }
        }

        private void PlanQuarterGroup(Instant hourStart, List<int> group)
        {
            if (stored.TryGetValue(hourStart, out Reading? hour) && hour.DurationMinutes == Reading.HourMinutes)
            {
                decimal fileSum = group.Sum(index => series.Values[index]!.Value);
                if (fileSum == hour.Kwh)
                {
                    // Finer wins: the hour is replaced by its quarters, whatever the policy.
                    _identical += group.Count;
                    ReplaceWithGroup(hour, group);
                    return;
                }

                Differ(group.Count, [hour], hourStart, Reading.HourMinutes, hour.Kwh, fileSum);
                if (Overwrites)
                {
                    ReplaceWithGroup(hour, group);
                }

                return;
            }

            foreach (int index in group)
            {
                Instant start = series.SlotStart(index);
                if (stored.TryGetValue(start, out Reading? quarter) && quarter.DurationMinutes == Reading.QuarterMinutes)
                {
                    PlanSameSlot(index, start, quarter, series.Values[index]!.Value);
                }
                else
                {
                    _new++;
                    Insert(index);
                }
            }
        }

        private void PlanSameSlot(int index, Instant start, Reading storedReading, decimal fileKwh)
        {
            if (storedReading.Kwh == fileKwh)
            {
                _identical++;
                return;
            }

            Differ(1, [storedReading], start, series.ResolutionMinutes, storedReading.Kwh, fileKwh);
            if (Overwrites)
            {
                _deletes.Add(start);
                Insert(index);
            }
        }

        private void ReplaceWithGroup(Reading hour, List<int> group)
        {
            _deletes.Add(hour.StartUtc);
            foreach (int index in group)
            {
                Insert(index);
            }
        }

        private void Differ(int fileReadings, IReadOnlyCollection<Reading> storedGroup, Instant start, int resolutionMinutes, decimal storedKwh, decimal fileKwh)
        {
            bool manual = storedGroup.Any(reading => reading.Source == ReadingSource.Manual);
            _differing += fileReadings;
            if (manual)
            {
                _differingManual += fileReadings;
            }

            if (_samples.Count < MaxSamples)
            {
                _samples.Add(new ImportSample(
                    series.EnergyType, start, resolutionMinutes, storedKwh, fileKwh, manual ? ReadingSource.Manual : ReadingSource.Imported));
            }
        }

        private void Insert(int index)
        {
            _inserts.Add(Reading.Create(
                objectId,
                series.EnergyType,
                series.SlotStart(index),
                series.ResolutionMinutes,
                series.Values[index]!.Value,
                ReadingSource.Imported,
                _estimated.Contains(index) ? ReadingQuality.Estimated : ReadingQuality.Measured));
        }
    }
}
