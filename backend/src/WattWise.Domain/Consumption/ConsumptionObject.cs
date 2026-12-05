using System.Text;

namespace WattWise.Domain.Consumption;

/// <summary>A named place of an account whose readings are kept (a home, a summer house). Its name is unique per account ignoring case.</summary>
public sealed class ConsumptionObject
{
    /// <summary>The longest name, in characters, after trimming.</summary>
    public const int NameMaxLength = 60;

    /// <summary>The most decimals the permitted power keeps.</summary>
    public const int PermittedPowerDecimals = 3;

    // Used by EF Core.
    private ConsumptionObject()
    {
    }

    private ConsumptionObject(Guid id, Guid accountId, string name, decimal? permittedPowerKw)
    {
        Id = id;
        AccountId = accountId;
        Name = name;
        NormalizedName = NormalizeName(name);
        PermittedPowerKw = permittedPowerKw;
    }

    public Guid Id { get; private set; }

    public Guid AccountId { get; private set; }

    /// <summary>The name as the user wrote it, trimmed.</summary>
    public string Name { get; private set; } = string.Empty;

    /// <summary>The key the name is unique by: see <see cref="NormalizeName"/>.</summary>
    public string NormalizedName { get; private set; } = string.Empty;

    /// <summary>The power the grid connection allows, in kW; <c>null</c> when not set.</summary>
    public decimal? PermittedPowerKw { get; private set; }

    /// <summary>Starts an object of the account. The input is validated before this call; a value that breaks a rule throws <see cref="ArgumentException"/>.</summary>
    public static ConsumptionObject Create(Guid accountId, string name, decimal? permittedPowerKw)
    {
        ArgumentOutOfRangeException.ThrowIfEqual(accountId, Guid.Empty);
        string trimmed = CheckName(name);
        CheckPermittedPower(permittedPowerKw);

        return new ConsumptionObject(Guid.CreateVersion7(), accountId, trimmed, permittedPowerKw);
    }

    /// <summary>Replaces the name and the permitted power; a <c>null</c> power clears it.</summary>
    public void Update(string name, decimal? permittedPowerKw)
    {
        string trimmed = CheckName(name);
        CheckPermittedPower(permittedPowerKw);

        Name = trimmed;
        NormalizedName = NormalizeName(trimmed);
        PermittedPowerKw = permittedPowerKw;
    }

    /// <summary>Sets the permitted power, as an import with the file's value does.</summary>
    public void SetPermittedPower(decimal permittedPowerKw)
    {
        CheckPermittedPower(permittedPowerKw);

        PermittedPowerKw = permittedPowerKw;
    }

    /// <summary>
    /// The form a name is compared in: trimmed, NFKC-normalized, lowercase. Computed here, so it doesn't depend on the
    /// database's locale. Text that isn't valid Unicode (a lone surrogate) skips the normalization.
    /// </summary>
    public static string NormalizeName(string name)
    {
        ArgumentNullException.ThrowIfNull(name);

        string trimmed = name.Trim();
        try
        {
            trimmed = trimmed.Normalize(NormalizationForm.FormKC);
        }
        catch (ArgumentException)
        {
            // Text that isn't valid Unicode (a lone surrogate) is kept as it is. System.Text.Json rejects such a body before it reaches
            // the domain, so this is defensive only.
        }

        return trimmed.ToLowerInvariant();
    }

    private static string CheckName(string name)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);

        string trimmed = name.Trim();
        ArgumentOutOfRangeException.ThrowIfGreaterThan(trimmed.Length, NameMaxLength, nameof(name));
        return trimmed;
    }

    private static void CheckPermittedPower(decimal? permittedPowerKw)
    {
        if (permittedPowerKw is not { } value)
        {
            return;
        }

        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(value, nameof(permittedPowerKw));
        if (value != Math.Round(value, PermittedPowerDecimals))
        {
            throw new ArgumentOutOfRangeException(nameof(permittedPowerKw), "The permitted power has more than 3 decimals.");
        }
    }
}
