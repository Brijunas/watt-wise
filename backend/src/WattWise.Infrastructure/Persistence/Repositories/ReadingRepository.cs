using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;

using NodaTime;

using Npgsql;

using NpgsqlTypes;

using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;

namespace WattWise.Infrastructure.Persistence.Repositories;

internal sealed class ReadingRepository(AppDbContext context) : IReadingRepository
{
    private static readonly Duration LongestReading = Duration.FromMinutes(Reading.HourMinutes);

    public async Task<IReadOnlyList<Reading>> GetOverlappingAsync(
        Guid objectId, EnergyType energyType, Instant fromUtc, Instant toUtc, CancellationToken cancellationToken)
    {
        // A reading that starts earlier than the longest one before fromUtc can't reach it; the end is checked after the read.
        Instant earliestStart = fromUtc - LongestReading;
        List<Reading> candidates = await context.Set<Reading>().AsNoTracking()
            .Where(reading => reading.ObjectId == objectId
                && reading.EnergyType == energyType
                && reading.StartUtc >= earliestStart
                && reading.StartUtc < toUtc)
            .OrderBy(reading => reading.StartUtc)
            .ToListAsync(cancellationToken);
        return [.. candidates.Where(reading => reading.StartUtc + Duration.FromMinutes(reading.DurationMinutes) > fromUtc)];
    }

    public async Task ReplaceAsync(
        Guid objectId, EnergyType energyType, IReadOnlyCollection<Instant> deleteStarts, IReadOnlyCollection<Reading> inserts, CancellationToken cancellationToken)
    {
        // Delete first: a quarter at the start of a stored hour has the hour's key. Both statements run on the context's open transaction.
        if (deleteStarts.Count > 0)
        {
            Instant[] starts = [.. deleteStarts];
            await context.Set<Reading>()
                .Where(reading => reading.ObjectId == objectId && reading.EnergyType == energyType && starts.Contains(reading.StartUtc))
                .ExecuteDeleteAsync(cancellationToken);
        }

        if (inserts.Count > 0)
        {
            await CopyAsync(inserts, cancellationToken);
        }
    }

    public async Task<Reading?> UpdateKwhAsync(
        Guid objectId, EnergyType energyType, Instant startUtc, decimal kwh, CancellationToken cancellationToken)
    {
        int updated = await context.Set<Reading>()
            .Where(reading => reading.ObjectId == objectId && reading.EnergyType == energyType && reading.StartUtc == startUtc)
            .ExecuteUpdateAsync(
                setters => setters
                    .SetProperty(reading => reading.Kwh, kwh)
                    .SetProperty(reading => reading.Source, ReadingSource.Manual)
                    .SetProperty(reading => reading.Quality, ReadingQuality.Measured),
                cancellationToken);
        if (updated == 0)
        {
            return null;
        }

        return await context.Set<Reading>().AsNoTracking()
            .SingleAsync(reading => reading.ObjectId == objectId && reading.EnergyType == energyType && reading.StartUtc == startUtc, cancellationToken);
    }

    public async Task<bool> DeleteAsync(Guid objectId, EnergyType energyType, Instant startUtc, CancellationToken cancellationToken)
    {
        int deleted = await context.Set<Reading>()
            .Where(reading => reading.ObjectId == objectId && reading.EnergyType == energyType && reading.StartUtc == startUtc)
            .ExecuteDeleteAsync(cancellationToken);
        return deleted > 0;
    }

    public async Task<int> DeleteRangeAsync(Guid objectId, EnergyType energyType, Instant fromUtc, Instant toUtc, CancellationToken cancellationToken)
    {
        return await context.Set<Reading>()
            .Where(reading => reading.ObjectId == objectId && reading.EnergyType == energyType && reading.StartUtc >= fromUtc && reading.StartUtc < toUtc)
            .ExecuteDeleteAsync(cancellationToken);
    }

    private async Task CopyAsync(IReadOnlyCollection<Reading> inserts, CancellationToken cancellationToken)
    {
        IEntityType type = context.Model.FindEntityType(typeof(Reading))!;
        StoreObjectIdentifier table = StoreObjectIdentifier.Table(type.GetTableName()!, type.GetSchema() ?? context.Model.GetDefaultSchema());
        string Column(string property)
        {
            return $"\"{type.FindProperty(property)!.GetColumnName(table)}\"";
        }

        string command = $"COPY \"{table.Schema}\".\"{table.Name}\" ({Column(nameof(Reading.ObjectId))}, {Column(nameof(Reading.EnergyType))}, "
            + $"{Column(nameof(Reading.StartUtc))}, {Column(nameof(Reading.DurationMinutes))}, {Column(nameof(Reading.Kwh))}, "
            + $"{Column(nameof(Reading.Source))}, {Column(nameof(Reading.Quality))}) FROM STDIN (FORMAT BINARY)";

        await context.Database.OpenConnectionAsync(cancellationToken);
        try
        {
            NpgsqlConnection connection = (NpgsqlConnection)context.Database.GetDbConnection();
            await using NpgsqlBinaryImporter importer = await connection.BeginBinaryImportAsync(command, cancellationToken);
            foreach (Reading reading in inserts)
            {
                await importer.StartRowAsync(cancellationToken);
                await importer.WriteAsync(reading.ObjectId, NpgsqlDbType.Uuid, cancellationToken);
                await importer.WriteAsync(EnergyTypeCodes.ToCode(reading.EnergyType), NpgsqlDbType.Text, cancellationToken);
                await importer.WriteAsync(reading.StartUtc, NpgsqlDbType.TimestampTz, cancellationToken);
                await importer.WriteAsync((short)reading.DurationMinutes, NpgsqlDbType.Smallint, cancellationToken);
                await importer.WriteAsync(reading.Kwh, NpgsqlDbType.Numeric, cancellationToken);
                await importer.WriteAsync(ReadingColumnText.Source(reading.Source), NpgsqlDbType.Text, cancellationToken);
                await importer.WriteAsync(ReadingColumnText.Quality(reading.Quality), NpgsqlDbType.Text, cancellationToken);
            }

            await importer.CompleteAsync(cancellationToken);
        }
        finally
        {
            await context.Database.CloseConnectionAsync();
        }
    }
}
