using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

using WattWise.Domain.Accounts;
using WattWise.Domain.Consumption;

namespace WattWise.Infrastructure.Persistence.Configurations;

internal sealed class ConsumptionObjectConfiguration : IEntityTypeConfiguration<ConsumptionObject>
{
    /// <summary>The table's name; the raw SQL that locks a row names it too.</summary>
    public const string TableName = "consumption_objects";

    public void Configure(EntityTypeBuilder<ConsumptionObject> builder)
    {
        builder.ToTable(TableName);
        builder.HasKey(consumptionObject => consumptionObject.Id);
        builder.Property(consumptionObject => consumptionObject.Id).ValueGeneratedNever();
        builder.Property(consumptionObject => consumptionObject.Name).HasMaxLength(ConsumptionObject.NameMaxLength).IsRequired();

        // No maximum: NFKC can make a 60-character name longer.
        builder.Property(consumptionObject => consumptionObject.NormalizedName).IsRequired();

        // Plain numeric, no precision: the validator limits the decimals, and a large value must not fail the save.
        builder.Property(consumptionObject => consumptionObject.PermittedPowerKw).HasColumnType("numeric");

        builder.HasIndex(consumptionObject => new { consumptionObject.AccountId, consumptionObject.NormalizedName }).IsUnique();

        // Deleting an account deletes its consumption objects.
        builder.HasOne<Account>()
            .WithMany()
            .HasForeignKey(consumptionObject => consumptionObject.AccountId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
