namespace WattWise.Domain.Consumption;

/// <summary>Which way the energy flows: <c>P+</c> is taken from the grid, <c>P-</c> is returned to it. <see cref="EnergyTypeCodes"/> holds the text each is stored and sent as.</summary>
public enum EnergyType
{
    PPlus,
    PMinus,
}
