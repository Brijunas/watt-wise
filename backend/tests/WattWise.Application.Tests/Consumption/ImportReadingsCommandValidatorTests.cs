using FluentValidation.Results;

using NodaTime;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Tests.Consumption;

public class ImportReadingsCommandValidatorTests
{
    private static readonly Instant Midnight = Instant.FromUtc(2026, 1, 1, 0, 0);

    private static ImportSeries Valid(
        EnergyType energyType = EnergyType.PPlus,
        int resolution = 15,
        Instant? start = null,
        IReadOnlyList<decimal?>? values = null,
        IReadOnlyList<int>? estimated = null) =>
        new(energyType, resolution, start ?? Midnight, values ?? [1m, null, 2m], estimated ?? []);

    private static async Task<string[]> ErrorsOfAsync(
        ImportSeries[] series, decimal? power = null, ConflictPolicy policy = ConflictPolicy.Overwrite)
    {
        ValidationResult result = await new ImportReadingsCommandValidator().ValidateAsync(
            new ImportReadingsCommand(Guid.NewGuid(), Guid.NewGuid(), series, power, policy, false), TestContext.Current.CancellationToken);
        return [.. result.Errors.Select(error => $"{error.PropertyName}: {error.ErrorMessage}")];
    }

    private static Task<string[]> ErrorsOfAsync(ImportSeries series) => ErrorsOfAsync([series]);

    /// <summary>The errors as one text: a tuple that holds arrays would compare them by reference.</summary>
    private static string Text(string[] errors) => string.Join(" & ", errors);

    private static decimal?[] Repeated(int count) => [.. Enumerable.Repeat((decimal?)1m, count)];

    [Fact]
    public async Task One_valid_series_and_two_valid_series_have_no_errors()
    {
        Assert.Equal(
            (string.Empty, string.Empty),
            (Text(await ErrorsOfAsync(Valid())), Text(await ErrorsOfAsync([Valid(), Valid(EnergyType.PMinus, 60)], 7.5m, ConflictPolicy.FillMissing))));
    }

    [Fact]
    public async Task A_value_of_zero_is_accepted()
    {
        Assert.Empty(await ErrorsOfAsync(Valid(values: [0m, 1m])));
    }

    [Fact]
    public async Task No_series_is_rejected()
    {
        Assert.Equal(["Series: 'Series' must hold one or two series."], await ErrorsOfAsync([]));
    }

    [Fact]
    public async Task Two_series_of_one_energy_type_are_rejected()
    {
        Assert.Equal(
            ["Series: 'Series' must hold at most one series per energy type."],
            await ErrorsOfAsync([Valid(), Valid()]));
    }

    [Fact]
    public async Task An_unknown_energy_type_is_rejected_at_its_index()
    {
        Assert.Equal(
            ["Series[1].EnergyType: 'Energy Type' is not a known energy type."],
            await ErrorsOfAsync([Valid(), Valid((EnergyType)99)]));
    }

    [Fact]
    public async Task A_resolution_that_is_not_15_or_60_is_rejected_and_the_rules_that_need_it_pass()
    {
        Assert.Equal(["Series[0].ResolutionMinutes: 'Resolution Minutes' must be 15 or 60."], await ErrorsOfAsync(Valid(resolution: 30, start: Midnight + Duration.FromMinutes(7))));
    }

    [Fact]
    public async Task A_start_that_is_not_a_multiple_of_the_resolution_is_rejected()
    {
        Assert.Equal(
            ["Series[0].StartUtc: 'Start Utc' must be a valid time aligned to the resolution."],
            await ErrorsOfAsync(Valid(start: Midnight + Duration.FromMinutes(15), resolution: 60)));
    }

    [Fact]
    public async Task A_start_a_second_off_the_quarter_is_rejected()
    {
        Assert.Equal(
            ["Series[0].StartUtc: 'Start Utc' must be a valid time aligned to the resolution."],
            await ErrorsOfAsync(Valid(start: Midnight + Duration.FromSeconds(1))));
    }

    [Fact]
    public async Task A_start_after_the_latest_start_is_rejected()
    {
        Assert.Equal(
            ["Series[0].StartUtc: 'Start Utc' must be a valid time aligned to the resolution."],
            await ErrorsOfAsync(Valid(start: Instant.MaxValue)));
    }

    [Fact]
    public async Task A_quarter_start_is_accepted_for_a_quarter_series()
    {
        Assert.Empty(await ErrorsOfAsync(Valid(start: Midnight + Duration.FromMinutes(45))));
    }

    [Fact]
    public async Task No_value_is_rejected()
    {
        Assert.Equal(["Series[0].Values: 'Values' must hold at least one value."], await ErrorsOfAsync(Valid(values: [])));
    }

    [Fact]
    public async Task Only_null_values_are_rejected()
    {
        Assert.Equal(
            ["Series[0].Values: 'Values' must hold at least one value that is not null."],
            await ErrorsOfAsync(Valid(values: [null, null])));
    }

    [Fact]
    public async Task A_negative_value_is_rejected_without_repeating_it()
    {
        Assert.Equal(
            ["Series[0].Values: 'Values' must not hold a negative value."],
            await ErrorsOfAsync(Valid(values: [1m, -123456.789m])));
    }

    [Fact]
    public async Task A_value_above_the_maximum_is_rejected_and_the_maximum_is_accepted()
    {
        Assert.Equal(
            ("Series[0].Values: 'Values' must not hold a value above 999999999.999.", string.Empty),
            (Text(await ErrorsOfAsync(Valid(values: [1000000000m]))), Text(await ErrorsOfAsync(Valid(values: [999_999_999.999m])))));
    }

    [Fact]
    public async Task A_value_with_four_decimals_is_rejected_and_one_with_trailing_zeros_is_accepted()
    {
        Assert.Equal(
            ("Series[0].Values: 'Values' must not hold a value with more than 3 decimals.", string.Empty),
            (Text(await ErrorsOfAsync(Valid(values: [0.0001m]))), Text(await ErrorsOfAsync(Valid(values: [1.5000m])))));
    }

    [Fact]
    public async Task An_hourly_series_of_37_months_fits_and_one_more_hour_does_not()
    {
        // 2026-01-01 to 2029-02-01 is 1127 days: 27048 hours.
        Assert.Equal(
            (string.Empty, "Series[0].Values: 'Values' must span at most 37 months."),
            (Text(await ErrorsOfAsync(Valid(resolution: 60, values: Repeated(27048)))), Text(await ErrorsOfAsync(Valid(resolution: 60, values: Repeated(27049))))));
    }

    [Fact]
    public async Task A_quarter_series_of_37_months_fits_and_one_more_quarter_does_not()
    {
        Assert.Equal(
            (string.Empty, "Series[0].Values: 'Values' must span at most 37 months."),
            (Text(await ErrorsOfAsync(Valid(values: Repeated(27048 * 4)))), Text(await ErrorsOfAsync(Valid(values: Repeated(27048 * 4 + 1))))));
    }

    [Fact]
    public async Task A_span_counted_from_a_start_on_the_31st_ends_at_the_end_of_the_shorter_month()
    {
        // 2026-01-31 + 37 months = 2029-02-28: 1124 days = 26976 hours.
        Instant start = Instant.FromUtc(2026, 1, 31, 0, 0);

        Assert.Equal(
            (string.Empty, "Series[0].Values: 'Values' must span at most 37 months."),
            (Text(await ErrorsOfAsync(Valid(resolution: 60, start: start, values: Repeated(26976)))),
                Text(await ErrorsOfAsync(Valid(resolution: 60, start: start, values: Repeated(26977))))));
    }

    [Fact]
    public async Task More_slots_than_the_most_a_series_can_hold_are_rejected_even_when_the_resolution_is_invalid()
    {
        Assert.Equal(
            [
                "Series[0].ResolutionMinutes: 'Resolution Minutes' must be 15 or 60.",
                "Series[0].Values: 'Values' must span at most 37 months.",
            ],
            await ErrorsOfAsync(Valid(resolution: 30, values: Repeated(ImportBounds.MaxSlots + 1))));
    }

    [Fact]
    public async Task A_series_with_exactly_the_most_slots_but_an_invalid_resolution_adds_no_span_error()
    {
        Assert.Equal(
            ["Series[0].ResolutionMinutes: 'Resolution Minutes' must be 15 or 60."],
            await ErrorsOfAsync(Valid(resolution: 30, values: Repeated(ImportBounds.MaxSlots))));
    }

    [Fact]
    public async Task Ascending_estimated_indexes_of_values_that_are_not_null_are_accepted()
    {
        Assert.Empty(await ErrorsOfAsync(Valid(estimated: [0, 2])));
    }

    [Theory]
    [InlineData("2,0")]
    [InlineData("0,0")]
    [InlineData("3")]
    [InlineData("-1")]
    [InlineData("1")]
    public async Task Estimated_indexes_that_descend_repeat_leave_the_values_or_point_at_a_null_are_rejected(string indexes)
    {
        int[] estimated = [.. indexes.Split(',').Select(int.Parse)];

        Assert.Equal(
            ["Series[0].Estimated: 'Estimated' must be ascending indexes of values that are not null."],
            await ErrorsOfAsync(Valid(estimated: estimated)));
    }

    [Fact]
    public async Task A_permitted_power_of_zero_or_with_four_decimals_is_rejected_and_a_valid_one_accepted()
    {
        Assert.Equal(
            ("PermittedPowerKw: 'Permitted Power Kw' must be greater than 0.", "PermittedPowerKw: 'Permitted Power Kw' must have at most 3 decimals.", string.Empty),
            (Text(await ErrorsOfAsync([Valid()], 0m)), Text(await ErrorsOfAsync([Valid()], 0.0001m)), Text(await ErrorsOfAsync([Valid()], 0.001m))));
    }

    [Fact]
    public async Task An_unknown_conflict_policy_is_rejected()
    {
        Assert.Equal(
            ["ConflictPolicy: 'Conflict Policy' is not a known conflict policy."],
            await ErrorsOfAsync([Valid()], null, (ConflictPolicy)7));
    }

    [Fact]
    public async Task Each_wrong_field_of_each_series_is_reported_once_at_its_own_index()
    {
        Assert.Equal(
            [
                "Series[0].Values: 'Values' must not hold a negative value.",
                "Series[1].Estimated: 'Estimated' must be ascending indexes of values that are not null.",
            ],
            await ErrorsOfAsync([Valid(values: [-1m, -2m, -3m]), Valid(EnergyType.PMinus, estimated: [1])]));
    }
}
