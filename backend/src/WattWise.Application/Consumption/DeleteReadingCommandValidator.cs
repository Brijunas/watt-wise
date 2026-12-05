using FluentValidation;

using NodaTime;

using WattWise.Domain.Consumption;

namespace WattWise.Application.Consumption;

/// <summary>The rules of a deleted reading's key. A time with a decoded space (an unencoded <c>+00:00</c>) or another offset is a message on <c>startUtc</c>.</summary>
public sealed class DeleteReadingCommandValidator : AbstractValidator<DeleteReadingCommand>
{
    public DeleteReadingCommandValidator()
    {
        RuleFor(command => command.EnergyType).MustBeEnergyTypeCode();
        RuleFor(command => command.StartUtc)
            .Must(text => ReadingQueryText.TryParseUtcInstant(text, out Instant start) && ReadingRange.IsValidStart(start))
            .WithMessage("'{PropertyName}' must be a time in UTC like 2026-01-01T22:00:00Z (or +00:00, URL-encoded).");
    }
}
