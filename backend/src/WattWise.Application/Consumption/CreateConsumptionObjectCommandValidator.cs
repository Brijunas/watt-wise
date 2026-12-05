using FluentValidation;

namespace WattWise.Application.Consumption;

public sealed class CreateConsumptionObjectCommandValidator : AbstractValidator<CreateConsumptionObjectCommand>
{
    public CreateConsumptionObjectCommandValidator()
    {
        RuleFor(command => command.Name).MustBeConsumptionObjectName();
        RuleFor(command => command.PermittedPowerKw).MustBePermittedPower();
    }
}
