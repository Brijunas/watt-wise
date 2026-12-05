using System.Globalization;

using NodaTime;

using WattWise.Domain.Consumption;

namespace WattWise.Domain.Tests.Consumption;

/// <summary>What the planner tests share: stored readings and series on 2026-01-01 (UTC), and a one-line text of a plan.</summary>
internal static class PlanSupport
{
    public static readonly Guid ObjectId = Guid.Parse("00000000-0000-0000-0000-0000000000c1");

    public static readonly Instant Midnight = Instant.FromUtc(2026, 1, 1, 0, 0);

    /// <summary>A time of day on 2026-01-01 (UTC).</summary>
    public static Instant At(int hour, int minute = 0) => Midnight + Duration.FromMinutes(hour * 60 + minute);

    public static Reading Quarter(Instant start, decimal kwh, ReadingSource source = ReadingSource.Imported, EnergyType energyType = EnergyType.PPlus) =>
        Reading.Create(ObjectId, energyType, start, 15, kwh, source, ReadingQuality.Measured);

    public static Reading Hour(Instant start, decimal kwh, ReadingSource source = ReadingSource.Imported, EnergyType energyType = EnergyType.PPlus) =>
        Reading.Create(ObjectId, energyType, start, 60, kwh, source, ReadingQuality.Measured);

    public static ImportSeries QuarterSeries(Instant start, params decimal?[] values) =>
        new(EnergyType.PPlus, 15, start, values, []);

    public static ImportSeries HourSeries(Instant start, params decimal?[] values) =>
        new(EnergyType.PPlus, 60, start, values, []);

    public static ImportPlan Plan(ImportSeries series, ConflictPolicy policy, params Reading[] stored) =>
        ReadingImportPlanner.Plan(ObjectId, series, stored, policy);

    /// <summary>The time of day of an instant, <c>HH:mm</c>.</summary>
    public static string Time(Instant instant) => instant.InUtc().TimeOfDay.ToString("HH:mm", CultureInfo.InvariantCulture);

    /// <summary>
    /// A plan on one line: <c>new/identical/differing/manual/written del[starts] ins[start=kWh]</c>, an estimated reading with an
    /// <c>e</c> after its kWh.
    /// </summary>
    public static string Describe(ImportPlan plan) =>
        $"{plan.NewReadings}/{plan.IdenticalReadings}/{plan.DifferingReadings}/{plan.DifferingManualReadings}/{plan.WrittenReadings}"
        + $" del[{string.Join(",", plan.DeleteStarts.Select(Time))}]"
        + $" ins[{string.Join(",", plan.Inserts.Select(insert => $"{Time(insert.StartUtc)}={insert.Kwh.ToString(CultureInfo.InvariantCulture)}{(insert.Quality == ReadingQuality.Estimated ? "e" : string.Empty)}"))}]";

    /// <summary>The samples of a plan, each as <c>HH:mm resolution stored-&gt;file source</c>, joined with a semicolon.</summary>
    public static string Samples(ImportPlan plan) =>
        string.Join(
            ";",
            plan.Samples.Select(sample =>
                $"{sample.EnergyType} {Time(sample.StartUtc)} {sample.ResolutionMinutes} {sample.StoredKwh.ToString(CultureInfo.InvariantCulture)}->{sample.FileKwh.ToString(CultureInfo.InvariantCulture)} {sample.StoredSource}"));
}
