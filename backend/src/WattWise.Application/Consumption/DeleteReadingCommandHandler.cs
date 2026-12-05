using Mediator;

using NodaTime;

using WattWise.Application.Results;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

public sealed class DeleteReadingCommandHandler(
    IConsumptionObjectRepository objects,
    IReadingRepository readings,
    ITransactionRunner transactions)
    : ICommandHandler<DeleteReadingCommand, Result<Unit>>
{
    public async ValueTask<Result<Unit>> Handle(DeleteReadingCommand command, CancellationToken cancellationToken)
    {
        EnergyType energyType = ReadingQueryText.ParseEnergyType(command.EnergyType);
        ReadingQueryText.TryParseUtcInstant(command.StartUtc, out Instant startUtc);

        return await transactions.ExecuteAsync<Unit>(
            async token =>
            {
                ConsumptionObject? locked = await objects.GetForUpdateAsync(command.AccountId, command.ObjectId, token);
                if (locked is null)
                {
                    return ConsumptionErrors.ObjectNotFound();
                }

                // No reading starts off a quarter hour; asking would let the database truncate the start onto one that does.
                if (!Reading.IsAligned(startUtc, Reading.QuarterMinutes))
                {
                    return ConsumptionErrors.ReadingNotFound();
                }

                return await readings.DeleteAsync(locked.Id, energyType, startUtc, token)
                    ? Unit.Value
                    : ConsumptionErrors.ReadingNotFound();
            },
            cancellationToken);
    }
}
