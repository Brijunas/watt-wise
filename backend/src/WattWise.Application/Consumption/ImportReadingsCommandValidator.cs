using FluentValidation;

namespace WattWise.Application.Consumption;

/// <summary>The rules of an import's own fields. Each series field gets its own messages, never one per element, and none repeats a submitted value.</summary>
public sealed class ImportReadingsCommandValidator : AbstractValidator<ImportReadingsCommand>
{
    public ImportReadingsCommandValidator()
    {
        RuleFor(command => command.Series)
            .Must(series => series.Count is >= 1 and <= 2)
            .WithMessage("'{PropertyName}' must hold one or two series.")
            .Must(series => series.Select(item => item.EnergyType).Distinct().Count() == series.Count)
            .WithMessage("'{PropertyName}' must hold at most one series per energy type.");
        RuleForEach(command => command.Series).SetValidator(new ImportSeriesValidator());
        RuleFor(command => command.PermittedPowerKw).MustBePermittedPower();
        RuleFor(command => command.ConflictPolicy)
            .IsInEnum()
            .WithMessage("'{PropertyName}' is not a known conflict policy.");
    }
}
