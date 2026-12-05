using FluentValidation;

namespace WattWise.Application.Consumption;

public sealed class UpdateConsumptionObjectCommandValidator : AbstractValidator<UpdateConsumptionObjectCommand>
{
    public UpdateConsumptionObjectCommandValidator()
    {
        RuleFor(command => command.Name).MustBeConsumptionObjectName();
        RuleFor(command => command.PermittedPowerKw).MustBePermittedPower();
    }
}
