using Mediator;

using WattWise.Application.Results;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

public sealed class UpdateConsumptionObjectCommandHandler(IConsumptionObjectRepository objects, IUnitOfWork unitOfWork)
    : ICommandHandler<UpdateConsumptionObjectCommand, Result<ConsumptionObjectSummary>>
{
    public async ValueTask<Result<ConsumptionObjectSummary>> Handle(UpdateConsumptionObjectCommand command, CancellationToken cancellationToken)
    {
        ConsumptionObject? consumptionObject = await objects.GetAsync(command.AccountId, command.Id, cancellationToken);
        if (consumptionObject is null)
        {
            return ConsumptionErrors.ObjectNotFound();
        }

        // The object's own name is left out, so a rename that only changes the case succeeds.
        string normalizedName = ConsumptionObject.NormalizeName(command.Name!);
        if (await objects.NameTakenAsync(command.AccountId, normalizedName, command.Id, cancellationToken))
        {
            return ConsumptionErrors.NameTaken();
        }

        consumptionObject.Update(command.Name!, command.PermittedPowerKw);
        try
        {
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }
        catch (UniqueConflictException)
        {
            return ConsumptionErrors.NameTaken();
        }
        catch (ConcurrencyConflictException)
        {
            // The object was deleted between the load and the save.
            return ConsumptionErrors.ObjectNotFound();
        }

        return new ConsumptionObjectSummary(consumptionObject.Id, consumptionObject.Name, consumptionObject.PermittedPowerKw);
    }
}
