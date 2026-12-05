using Mediator;

using WattWise.Application.Results;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

public sealed class DeleteConsumptionObjectCommandHandler(IConsumptionObjectRepository objects, IUnitOfWork unitOfWork)
    : ICommandHandler<DeleteConsumptionObjectCommand, Result<Unit>>
{
    public async ValueTask<Result<Unit>> Handle(DeleteConsumptionObjectCommand command, CancellationToken cancellationToken)
    {
        ConsumptionObject? consumptionObject = await objects.GetAsync(command.AccountId, command.Id, cancellationToken);
        if (consumptionObject is null)
        {
            return ConsumptionErrors.ObjectNotFound();
        }

        objects.Remove(consumptionObject);
        try
        {
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }
        catch (ConcurrencyConflictException)
        {
            // Another request deleted it first.
            return ConsumptionErrors.ObjectNotFound();
        }

        return Unit.Value;
    }
}
