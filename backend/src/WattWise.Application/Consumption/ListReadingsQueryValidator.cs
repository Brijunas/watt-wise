using FluentValidation;

namespace WattWise.Application.Consumption;

/// <summary>The rules of the list's query values. Each message names its field and never repeats the value.</summary>
public sealed class ListReadingsQueryValidator : AbstractValidator<ListReadingsQuery>
{
    public ListReadingsQueryValidator()
    {
        RuleFor(query => query.EnergyType).MustBeEnergyTypeCode();
        this.AddRangeRules(query => query.From, query => query.To);
        this.AddCursorRule(query => query.Cursor, query => query.From, query => query.To);
    }
}
