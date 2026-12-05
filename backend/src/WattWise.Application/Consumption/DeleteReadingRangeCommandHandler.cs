using Mediator;

using WattWise.Application.Results;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

public sealed class DeleteReadingRangeCommandHandler(
    IConsumptionObjectRepository objects,
    IReadingRepository readings,
    ITransactionRunner transactions)
    : ICommandHandler<DeleteReadingRangeCommand, Result<int>>
{
    public async ValueTask<Result<int>> Handle(DeleteReadingRangeCommand command, CancellationToken cancellationToken)
    {
        EnergyType energyType = ReadingQueryText.ParseEnergyType(command.EnergyType);
        ReadingRange range = ReadingQueryText.ParseRange(command.From, command.To);

        return await transactions.ExecuteAsync<int>(
            async token =>
            {
                ConsumptionObject? locked = await objects.GetForUpdateAsync(command.AccountId, command.ObjectId, token);
                if (locked is null)
                {
                    return ConsumptionErrors.ObjectNotFound();
                }

                return await readings.DeleteRangeAsync(locked.Id, energyType, range.FromUtc, range.ToUtc, token);
            },
            cancellationToken);
    }
}
