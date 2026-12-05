using WattWise.Domain.Consumption;

namespace WattWise.Domain.Tests.Consumption;

public class EnergyTypeCodesTests
{
    [Theory]
    [InlineData(EnergyType.PPlus, "P+")]
    [InlineData(EnergyType.PMinus, "P-")]
    public void An_energy_type_has_its_code(EnergyType energyType, string code)
    {
        Assert.Equal(code, EnergyTypeCodes.ToCode(energyType));
    }

    [Theory]
    [InlineData("P+", EnergyType.PPlus)]
    [InlineData("P-", EnergyType.PMinus)]
    public void An_exact_code_parses(string code, EnergyType expected)
    {
        Assert.Equal((true, expected), (EnergyTypeCodes.TryParse(code, out EnergyType parsed), parsed));
    }

    [Theory]
    [InlineData("p+")]
    [InlineData("p-")]
    [InlineData("P")]
    [InlineData("Q+")]
    [InlineData(" P+")]
    [InlineData("")]
    [InlineData(null)]
    public void Anything_but_an_exact_code_does_not_parse(string? code)
    {
        Assert.False(EnergyTypeCodes.TryParse(code, out _));
    }
}
