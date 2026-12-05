using FluentValidation;

using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

/// <summary>The rules of one added reading. A rule that needs a valid resolution passes when that one is invalid, which its own rule reports.</summary>
public sealed class AddReadingCommandValidator : AbstractValidator<AddReadingCommand>
{
    public AddReadingCommandValidator()
    {
        RuleFor(command => command.EnergyType)
            .IsInEnum()
            .WithMessage("'{PropertyName}' is not a known energy type.");
        RuleFor(command => command.ResolutionMinutes)
            .Must(Reading.IsValidDuration)
            .WithMessage("'{PropertyName}' must be 15 or 60.");
        RuleFor(command => command.StartUtc)
            .Cascade(CascadeMode.Stop)
            .Must(ReadingRange.IsValidStart)
            .WithMessage("'{PropertyName}' must be a valid time.")
            .Must((command, start) => !Reading.IsValidDuration(command.ResolutionMinutes)
                || !ReadingRange.IsValidStart(start)
                || Reading.IsAligned(start, command.ResolutionMinutes))
            .WithMessage("'{PropertyName}' must be aligned to the resolution.");
        RuleFor(command => command.Kwh).MustBeValidKwh();
        RuleFor(command => command.ConflictPolicy)
            .IsInEnum()
            .WithMessage("'{PropertyName}' is not a known conflict policy.");
    }
}
