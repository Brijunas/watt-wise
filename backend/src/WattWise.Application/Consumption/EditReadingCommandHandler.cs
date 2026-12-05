using Mediator;

using WattWise.Application.Results;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

public sealed class EditReadingCommandHandler(
    IConsumptionObjectRepository objects,
    IReadingRepository readings,
    ITransactionRunner transactions)
    : ICommandHandler<EditReadingCommand, Result<ReadingSummary>>
{
    public async ValueTask<Result<ReadingSummary>> Handle(EditReadingCommand command, CancellationToken cancellationToken)
    {
        return await transactions.ExecuteAsync<ReadingSummary>(
            async token =>
            {
                ConsumptionObject? locked = await objects.GetForUpdateAsync(command.AccountId, command.ObjectId, token);
                if (locked is null)
                {
                    return ConsumptionErrors.ObjectNotFound();
                }

                // No reading starts off a quarter hour; asking would let the database truncate the start onto one that does.
                if (!Reading.IsAligned(command.StartUtc, Reading.QuarterMinutes))
                {
                    return ConsumptionErrors.ReadingNotFound();
                }

                Reading? updated = await readings.UpdateKwhAsync(locked.Id, command.EnergyType, command.StartUtc, command.Kwh, token);
                return updated is null ? ConsumptionErrors.ReadingNotFound() : ReadingSummaries.From(updated);
            },
            cancellationToken);
    }
}
