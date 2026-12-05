using WattWise.Domain.Consumption;

namespace WattWise.Domain.Tests.Consumption;

public class ConsumptionObjectTests
{
    private static readonly Guid AccountId = Guid.Parse("00000000-0000-0000-0000-0000000000a1");

    private static string Describe(ConsumptionObject consumptionObject) =>
        $"{consumptionObject.AccountId}|{consumptionObject.Name}|{consumptionObject.NormalizedName}|{consumptionObject.PermittedPowerKw?.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? "none"}";

    [Fact]
    public void Create_keeps_the_account_and_the_power_and_stores_the_trimmed_name_with_its_normalized_form()
    {
        ConsumptionObject created = ConsumptionObject.Create(AccountId, "  Šilas Namas ", 11.5m);

        Assert.Equal($"{AccountId}|Šilas Namas|šilas namas|11.5", Describe(created));
    }

    [Fact]
    public void Create_makes_a_version_7_id()
    {
        Assert.Equal(7, ConsumptionObject.Create(AccountId, "Home", null).Id.Version);
    }

    [Fact]
    public void Create_leaves_the_power_unset_when_none_is_given()
    {
        Assert.Null(ConsumptionObject.Create(AccountId, "Home", null).PermittedPowerKw);
    }

    [Fact]
    public void Create_rejects_an_empty_account_id()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => ConsumptionObject.Create(Guid.Empty, "Home", null));
    }

    [Fact]
    public void Create_rejects_a_missing_name()
    {
        Assert.Throws<ArgumentNullException>(() => ConsumptionObject.Create(AccountId, null!, null));
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public void Create_rejects_a_blank_name(string name)
    {
        Assert.Throws<ArgumentException>(() => ConsumptionObject.Create(AccountId, name, null));
    }

    [Fact]
    public void Create_accepts_a_name_of_60_characters_after_trimming()
    {
        ConsumptionObject created = ConsumptionObject.Create(AccountId, " " + new string('a', 60) + " ", null);

        Assert.Equal(60, created.Name.Length);
    }

    [Fact]
    public void Create_rejects_a_name_of_61_characters_after_trimming()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => ConsumptionObject.Create(AccountId, " " + new string('a', 61) + " ", null));
    }

    [Theory]
    [InlineData("0")]
    [InlineData("-1")]
    [InlineData("-0.001")]
    public void Create_rejects_a_power_that_is_not_greater_than_zero(string power)
    {
        Assert.Throws<ArgumentOutOfRangeException>(
            () => ConsumptionObject.Create(AccountId, "Home", decimal.Parse(power, System.Globalization.CultureInfo.InvariantCulture)));
    }

    [Fact]
    public void Create_rejects_a_power_with_4_decimals()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => ConsumptionObject.Create(AccountId, "Home", 0.0001m));
    }

    [Theory]
    [InlineData("0.001")]
    [InlineData("1.5000")]
    [InlineData("123456789012345.123")]
    public void Create_accepts_a_power_of_at_most_3_significant_decimals(string power)
    {
        ConsumptionObject created = ConsumptionObject.Create(AccountId, "Home", decimal.Parse(power, System.Globalization.CultureInfo.InvariantCulture));

        Assert.Equal(decimal.Parse(power, System.Globalization.CultureInfo.InvariantCulture), created.PermittedPowerKw);
    }

    [Fact]
    public void Update_replaces_the_name_the_normalized_name_and_the_power_and_keeps_the_ids()
    {
        ConsumptionObject consumptionObject = ConsumptionObject.Create(AccountId, "Home", 5m);
        Guid id = consumptionObject.Id;

        consumptionObject.Update("  Summer HOUSE ", 3.25m);

        Assert.Equal(($"{AccountId}|Summer HOUSE|summer house|3.25", id), (Describe(consumptionObject), consumptionObject.Id));
    }

    [Fact]
    public void Update_with_no_power_clears_it()
    {
        ConsumptionObject consumptionObject = ConsumptionObject.Create(AccountId, "Home", 5m);

        consumptionObject.Update("Home", null);

        Assert.Null(consumptionObject.PermittedPowerKw);
    }

    [Fact]
    public void Update_that_only_changes_the_case_changes_the_name_but_not_the_normalized_name()
    {
        ConsumptionObject consumptionObject = ConsumptionObject.Create(AccountId, "home", null);

        consumptionObject.Update("HOME", null);

        Assert.Equal("HOME|home", $"{consumptionObject.Name}|{consumptionObject.NormalizedName}");
    }

    [Fact]
    public void Update_rejects_a_missing_name()
    {
        ConsumptionObject consumptionObject = ConsumptionObject.Create(AccountId, "Home", null);

        Assert.Throws<ArgumentNullException>(() => consumptionObject.Update(null!, null));
    }

    [Theory]
    [InlineData("")]
    [InlineData("  ")]
    public void Update_rejects_a_blank_name(string name)
    {
        ConsumptionObject consumptionObject = ConsumptionObject.Create(AccountId, "Home", null);

        Assert.Throws<ArgumentException>(() => consumptionObject.Update(name, null));
    }

    [Fact]
    public void Update_rejects_a_name_of_61_characters()
    {
        ConsumptionObject consumptionObject = ConsumptionObject.Create(AccountId, "Home", null);

        Assert.Throws<ArgumentOutOfRangeException>(() => consumptionObject.Update(new string('a', 61), null));
    }

    [Fact]
    public void Update_rejects_a_power_of_zero()
    {
        ConsumptionObject consumptionObject = ConsumptionObject.Create(AccountId, "Home", null);

        Assert.Throws<ArgumentOutOfRangeException>(() => consumptionObject.Update("Home", 0m));
    }

    [Fact]
    public void Update_rejects_a_power_with_4_decimals()
    {
        ConsumptionObject consumptionObject = ConsumptionObject.Create(AccountId, "Home", null);

        Assert.Throws<ArgumentOutOfRangeException>(() => consumptionObject.Update("Home", 1.2345m));
    }

    [Fact]
    public void A_rejected_update_changes_nothing()
    {
        ConsumptionObject consumptionObject = ConsumptionObject.Create(AccountId, "Home", 5m);

        Assert.Throws<ArgumentOutOfRangeException>(() => consumptionObject.Update("New name", 0m));

        Assert.Equal($"{AccountId}|Home|home|5", Describe(consumptionObject));
    }

    [Theory]
    [InlineData("  Home \t\n", "home")]
    [InlineData("HOME", "home")]
    [InlineData("Šilas", "šilas")]
    [InlineData("šilas", "šilas")]
    [InlineData("ŠILAS", "šilas")]
    [InlineData("Šilas", "šilas")]
    [InlineData("ﬁnal", "final")]
    [InlineData("ＡＢ", "ab")]
    [InlineData("a b", "a b")]
    public void NormalizeName_trims_composes_folds_compatibility_forms_and_lowercases(string name, string expected)
    {
        Assert.Equal(expected, ConsumptionObject.NormalizeName(name));
    }

    [Fact]
    public void NormalizeName_keeps_a_lone_surrogate_and_still_lowercases()
    {
        Assert.Equal("\uD800a", ConsumptionObject.NormalizeName("\uD800A"));
    }

    [Fact]
    public void NormalizeName_rejects_null()
    {
        Assert.Throws<ArgumentNullException>(() => ConsumptionObject.NormalizeName(null!));
    }

    [Fact]
    public void SetPermittedPower_replaces_the_power_and_keeps_the_name()
    {
        ConsumptionObject consumptionObject = ConsumptionObject.Create(AccountId, "Home", 5m);

        consumptionObject.SetPermittedPower(7.5m);

        Assert.Equal($"{AccountId}|Home|home|7.5", Describe(consumptionObject));
    }

    [Theory]
    [InlineData("0")]
    [InlineData("-1")]
    [InlineData("0.0001")]
    public void SetPermittedPower_rejects_a_power_that_is_not_positive_or_has_4_decimals(string power)
    {
        ConsumptionObject consumptionObject = ConsumptionObject.Create(AccountId, "Home", 5m);

        Assert.Throws<ArgumentOutOfRangeException>(
            () => consumptionObject.SetPermittedPower(decimal.Parse(power, System.Globalization.CultureInfo.InvariantCulture)));
    }
}
