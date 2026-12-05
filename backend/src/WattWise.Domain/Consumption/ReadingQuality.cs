namespace WattWise.Domain.Consumption;

/// <summary>Whether a reading was measured or estimated.</summary>
public enum ReadingQuality
{
    /// <summary>ESO's <c>Faktinis</c>.</summary>
    Measured,

    /// <summary>ESO's <c>Prognozuotas</c>.</summary>
    Estimated,
}
