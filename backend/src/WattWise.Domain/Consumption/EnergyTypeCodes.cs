namespace WattWise.Domain.Consumption;

/// <summary>The text of an <see cref="EnergyType"/> in the database and on the wire: <c>P+</c> and <c>P-</c>.</summary>
public static class EnergyTypeCodes
{
    public const string PPlus = "P+";
    public const string PMinus = "P-";

    public static string ToCode(EnergyType energyType)
    {
        return energyType switch
        {
            EnergyType.PPlus => PPlus,
            EnergyType.PMinus => PMinus,
        };
    }

    /// <summary>The energy type for exactly this code (case-sensitive); <c>false</c> for anything else.</summary>
    public static bool TryParse(string? code, out EnergyType energyType)
    {
        switch (code)
        {
            case PPlus:
                energyType = EnergyType.PPlus;
                return true;
            case PMinus:
                energyType = EnergyType.PMinus;
                return true;
            default:
                energyType = default;
                return false;
        }
    }
}
