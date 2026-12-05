using WattWise.Application.Results;

namespace WattWise.Application.Consumption;

/// <summary>The errors of consumption objects.</summary>
public static class ConsumptionErrors
{
    public const string ObjectNotFoundCode = "Consumption.ObjectNotFound";
    public const string NameTakenCode = "Consumption.NameTaken";
    public const string ReadingNotFoundCode = "Consumption.ReadingNotFound";

    /// <summary>No reading starts at the given time (for an edit or a single delete) in the object's readings of the energy type.</summary>
    public static Error ReadingNotFound()
    {
        return Error.NotFound(ReadingNotFoundCode, "The reading does not exist.");
    }

    /// <summary>The same for an unknown id and another account's, so the answer reveals nothing about other accounts.</summary>
    public static Error ObjectNotFound()
    {
        return Error.NotFound(ObjectNotFoundCode, "The consumption object does not exist.");
    }

    public static Error NameTaken()
    {
        return Error.Conflict(NameTakenCode, "The account already has a consumption object with this name.");
    }
}
