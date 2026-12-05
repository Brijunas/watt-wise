using Mediator;

using NodaTime;

using WattWise.Application.Results;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

public sealed class AddReadingCommandHandler(
    IConsumptionObjectRepository objects,
    IReadingRepository readings,
    ITransactionRunner transactions)
    : ICommandHandler<AddReadingCommand, Result<AddedReading>>
{
    public async ValueTask<Result<AddedReading>> Handle(AddReadingCommand command, CancellationToken cancellationToken)
    {
        // The object's row lock serializes this with imports and other writes; the work loads everything itself, since it may run again.
        return await transactions.ExecuteAsync<AddedReading>(
            async token =>
            {
                ConsumptionObject? locked = await objects.GetForUpdateAsync(command.AccountId, command.ObjectId, token);
                if (locked is null)
                {
                    return ConsumptionErrors.ObjectNotFound();
                }

                Instant end = command.StartUtc + Duration.FromMinutes(command.ResolutionMinutes);
                IReadOnlyList<Reading> stored = await readings.GetOverlappingAsync(locked.Id, command.EnergyType, command.StartUtc, end, token);
                ManualReadingPlan plan = ManualReadingPlanner.PlanAdd(
                    locked.Id, command.EnergyType, command.StartUtc, command.ResolutionMinutes, command.Kwh, command.ConflictPolicy, stored);
                if (plan.Insert is not null)
                {
                    await readings.ReplaceAsync(locked.Id, command.EnergyType, plan.DeleteStarts, [plan.Insert], token);
                }

                return new AddedReading(plan.Outcome, plan.Insert is { } reading ? ReadingSummaries.From(reading) : null);
            },
            cancellationToken);
    }
}
