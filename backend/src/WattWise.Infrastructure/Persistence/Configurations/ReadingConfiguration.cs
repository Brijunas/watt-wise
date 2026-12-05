using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

using WattWise.Domain.Consumption;

namespace WattWise.Infrastructure.Persistence.Configurations;

internal sealed class ReadingConfiguration : IEntityTypeConfiguration<Reading>
{
    public void Configure(EntityTypeBuilder<Reading> builder)
    {
        builder.ToTable("readings", table =>
        {
            table.HasCheckConstraint("ck_readings_duration", "duration_minutes IN (15, 60)");

            // The start is a whole multiple of the duration since the epoch (epoch seconds are numeric, so a fraction fails too).
            table.HasCheckConstraint("ck_readings_start_aligned", "mod(extract(epoch from start_utc), duration_minutes * 60) = 0");
            table.HasCheckConstraint("ck_readings_kwh", "kwh >= 0");
            table.HasCheckConstraint("ck_readings_energy_type", "energy_type IN ('P+', 'P-')");
            table.HasCheckConstraint("ck_readings_source", "source IN ('imported', 'manual')");
            table.HasCheckConstraint("ck_readings_quality", "quality IN ('measured', 'estimated')");
        });

        // Readings of one object and energy type never overlap. That is kept in code, under the object's row lock; an exclusion
        // constraint would need the btree_gist extension.
        builder.HasKey(reading => new { reading.ObjectId, reading.EnergyType, reading.StartUtc });
        builder.Property(reading => reading.EnergyType)
            .HasConversion(energyType => EnergyTypeCodes.ToCode(energyType), text => ReadingColumnText.ParseEnergyType(text))
            .HasMaxLength(2)
            .IsRequired();
        builder.Property(reading => reading.DurationMinutes).HasConversion<short>().HasColumnType("smallint");
        builder.Property(reading => reading.Kwh).HasColumnType("numeric(12,3)");
        builder.Property(reading => reading.Source)
            .HasConversion(source => ReadingColumnText.Source(source), text => ReadingColumnText.ParseSource(text))
            .IsRequired();
        builder.Property(reading => reading.Quality)
            .HasConversion(quality => ReadingColumnText.Quality(quality), text => ReadingColumnText.ParseQuality(text))
            .IsRequired();

        // Deleting an object, or the account, deletes its readings.
        builder.HasOne<ConsumptionObject>()
            .WithMany()
            .HasForeignKey(reading => reading.ObjectId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
