namespace WattWise.Domain.Consumption;

/// <summary>What adding one reading by hand did.</summary>
public enum ManualReadingOutcome
{
    /// <summary>No stored reading overlapped the slot; the reading was written.</summary>
    Added,

    /// <summary>Stored readings overlapped the slot and were replaced by the new reading.</summary>
    Replaced,

    /// <summary>Stored readings overlapped the slot and were kept; nothing was written.</summary>
    Unchanged,
}
