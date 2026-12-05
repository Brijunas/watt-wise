namespace WattWise.Domain.Consumption;

/// <summary>Where a reading came from.</summary>
public enum ReadingSource
{
    /// <summary>Written by an import.</summary>
    Imported,

    /// <summary>Added or edited by the user.</summary>
    Manual,
}
