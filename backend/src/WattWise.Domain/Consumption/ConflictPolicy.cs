namespace WattWise.Domain.Consumption;

/// <summary>What an import does with a stored reading that differs from the file.</summary>
public enum ConflictPolicy
{
    /// <summary>Replaces the stored reading with the file's.</summary>
    Overwrite,

    /// <summary>Keeps the stored reading and writes only the slots that have none.</summary>
    FillMissing,
}
