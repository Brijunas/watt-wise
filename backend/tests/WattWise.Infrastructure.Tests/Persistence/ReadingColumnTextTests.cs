using WattWise.Domain.Consumption;
using WattWise.Infrastructure.Persistence;

namespace WattWise.Infrastructure.Tests.Persistence;

public class ReadingColumnTextTests
{
    [Theory]
    [InlineData(ReadingSource.Imported, "imported")]
    [InlineData(ReadingSource.Manual, "manual")]
    public void A_source_is_stored_as_lowercase_text_that_parses_back(ReadingSource source, string text)
    {
        Assert.Equal((text, source), (ReadingColumnText.Source(source), ReadingColumnText.ParseSource(text)));
    }

    [Theory]
    [InlineData(ReadingQuality.Measured, "measured")]
    [InlineData(ReadingQuality.Estimated, "estimated")]
    public void A_quality_is_stored_as_lowercase_text_that_parses_back(ReadingQuality quality, string text)
    {
        Assert.Equal((text, quality), (ReadingColumnText.Quality(quality), ReadingColumnText.ParseQuality(text)));
    }

    [Theory]
    [InlineData("P+", EnergyType.PPlus)]
    [InlineData("P-", EnergyType.PMinus)]
    public void A_known_energy_type_code_parses(string code, EnergyType expected)
    {
        Assert.Equal(expected, ReadingColumnText.ParseEnergyType(code));
    }

    [Fact]
    public void An_unknown_energy_type_code_throws_without_repeating_it()
    {
        InvalidOperationException exception = Assert.Throws<InvalidOperationException>(() => ReadingColumnText.ParseEnergyType("Q+"));

        Assert.Equal("The stored energy type is not known.", exception.Message);
    }

    [Fact]
    public void A_quality_that_is_not_known_fails_to_parse()
    {
        Assert.Throws<ArgumentException>(() => ReadingColumnText.ParseQuality("robot"));
    }

    [Fact]
    public void A_source_that_is_not_known_fails_to_parse()
    {
        Assert.Throws<ArgumentException>(() => ReadingColumnText.ParseSource("robot"));
    }
}
