using Mediator;

using WattWise.Application.Results;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

public sealed class ImportReadingsCommandHandler(
    IConsumptionObjectRepository objects,
    IReadingRepository readings,
    ITransactionRunner transactions,
    IUnitOfWork unitOfWork)
    : ICommandHandler<ImportReadingsCommand, Result<ImportSummary>>
{
    public async ValueTask<Result<ImportSummary>> Handle(ImportReadingsCommand command, CancellationToken cancellationToken)
    {
        if (command.DryRun)
        {
            ConsumptionObject? existing = await objects.GetAsync(command.AccountId, command.ObjectId, cancellationToken);
            if (existing is null)
            {
                return ConsumptionErrors.ObjectNotFound();
            }

            return (await PlanAsync(existing, command, cancellationToken)).Summary;
        }

        // The object's row lock serializes two imports and makes a delete of the object wait; the work loads everything itself, since it may run again.
        return await transactions.ExecuteAsync<ImportSummary>(
            async token =>
            {
                ConsumptionObject? locked = await objects.GetForUpdateAsync(command.AccountId, command.ObjectId, token);
                if (locked is null)
                {
                    return ConsumptionErrors.ObjectNotFound();
                }

                (ImportSummary summary, List<(ImportSeries Series, ImportPlan Plan)> plans) = await PlanAsync(locked, command, token);
                foreach ((ImportSeries series, ImportPlan plan) in plans)
                {
                    if (plan.DeleteStarts.Count > 0 || plan.Inserts.Count > 0)
                    {
                        await readings.ReplaceAsync(locked.Id, series.EnergyType, plan.DeleteStarts, plan.Inserts, token);
                    }
                }

                if (summary.PermittedPowerChange is { } change)
                {
                    locked.SetPermittedPower(change.ToKw);
                }

                await unitOfWork.SaveChangesAsync(token);
                return summary;
            },
            cancellationToken);
    }

    private async Task<(ImportSummary Summary, List<(ImportSeries Series, ImportPlan Plan)> Plans)> PlanAsync(
        ConsumptionObject consumptionObject, ImportReadingsCommand command, CancellationToken cancellationToken)
    {
        List<(ImportSeries Series, ImportPlan Plan)> plans = [];
        foreach (ImportSeries series in command.Series.OrderBy(item => item.EnergyType))
        {
            IReadOnlyList<Reading> stored = await readings.GetOverlappingAsync(
                consumptionObject.Id, series.EnergyType, series.StartUtc, series.End, cancellationToken);
            plans.Add((series, ReadingImportPlanner.Plan(consumptionObject.Id, series, stored, command.ConflictPolicy)));
        }

        PermittedPowerChange? change = command.PermittedPowerKw is { } power && power != consumptionObject.PermittedPowerKw
            ? new PermittedPowerChange(consumptionObject.PermittedPowerKw, power)
            : null;

        ImportSummary summary = new(
            command.DryRun,
            plans.Sum(item => item.Plan.NewReadings),
            plans.Sum(item => item.Plan.IdenticalReadings),
            plans.Sum(item => item.Plan.DifferingReadings),
            plans.Sum(item => item.Plan.DifferingManualReadings),
            plans.Sum(item => item.Plan.WrittenReadings),
            [.. plans.SelectMany(item => item.Plan.Samples).Take(ReadingImportPlanner.MaxSamples)],
            change);
        return (summary, plans);
    }
}
