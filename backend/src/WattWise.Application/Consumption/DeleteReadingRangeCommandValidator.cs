using FluentValidation;

namespace WattWise.Application.Consumption;

/// <summary>The rules of the range delete's query values. Each message names its field and never repeats the value.</summary>
public sealed class DeleteReadingRangeCommandValidator : AbstractValidator<DeleteReadingRangeCommand>
{
    public DeleteReadingRangeCommandValidator()
    {
        RuleFor(command => command.EnergyType).MustBeEnergyTypeCode();
        this.AddRangeRules(command => command.From, command => command.To);
    }
}
