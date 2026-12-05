using Mediator;

using WattWise.Application.Results;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

public sealed class CreateConsumptionObjectCommandHandler(IConsumptionObjectRepository objects, IUnitOfWork unitOfWork)
    : ICommandHandler<CreateConsumptionObjectCommand, Result<ConsumptionObjectSummary>>
{
    public async ValueTask<Result<ConsumptionObjectSummary>> Handle(CreateConsumptionObjectCommand command, CancellationToken cancellationToken)
    {
        string normalizedName = ConsumptionObject.NormalizeName(command.Name!);
        if (await objects.NameTakenAsync(command.AccountId, normalizedName, null, cancellationToken))
        {
            return ConsumptionErrors.NameTaken();
        }

        ConsumptionObject consumptionObject = ConsumptionObject.Create(command.AccountId, command.Name!, command.PermittedPowerKw);
        objects.Add(consumptionObject);
        try
        {
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }
        catch (UniqueConflictException)
        {
            // Another request stored the same name between the check and the save.
            return ConsumptionErrors.NameTaken();
        }

        return new ConsumptionObjectSummary(consumptionObject.Id, consumptionObject.Name, consumptionObject.PermittedPowerKw);
    }
}
