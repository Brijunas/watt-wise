using FluentValidation;

using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

/// <summary>The rules of an edited reading's key and kWh.</summary>
public sealed class EditReadingCommandValidator : AbstractValidator<EditReadingCommand>
{
    public EditReadingCommandValidator()
    {
        RuleFor(command => command.EnergyType)
            .IsInEnum()
            .WithMessage("'{PropertyName}' is not a known energy type.");
        RuleFor(command => command.StartUtc)
            .Must(ReadingRange.IsValidStart)
            .WithMessage("'{PropertyName}' must be a valid time.");
        RuleFor(command => command.Kwh).MustBeValidKwh();
    }
}
