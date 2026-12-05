namespace WattWise.Application;

/// <summary>A save broke a unique index: another request stored the same key first. The unit of work has dropped its tracked changes.</summary>
public sealed class UniqueConflictException : Exception
{
    public UniqueConflictException()
        : base("The data conflicts with data stored by another request.")
    {
    }

    public UniqueConflictException(Exception innerException)
        : base("The data conflicts with data stored by another request.", innerException)
    {
    }
}
