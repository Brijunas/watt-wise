using Mediator;

using Microsoft.Extensions.DependencyInjection;

using WattWise.Application.Behaviors;
using WattWise.Application.Consumption;
using WattWise.Application.Results;

namespace WattWise.Api.IntegrationTests.Consumption;

public class ConsumptionPipelineTests(ApiHostFixture fixture) : IClassFixture<ApiHostFixture>
{
    [Fact]
    public void The_host_runs_a_consumption_command_through_logging_then_validation()
    {
        using IServiceScope scope = fixture.Factory.Services.CreateScope();

        IPipelineBehavior<CreateConsumptionObjectCommand, Result<ConsumptionObjectSummary>>[] behaviors = [.. scope.ServiceProvider
            .GetServices<IPipelineBehavior<CreateConsumptionObjectCommand, Result<ConsumptionObjectSummary>>>()];

        Assert.Equal(
            [
                typeof(LoggingBehavior<CreateConsumptionObjectCommand, Result<ConsumptionObjectSummary>>),
                typeof(ValidationBehavior<CreateConsumptionObjectCommand, Result<ConsumptionObjectSummary>>),
            ],
            behaviors.Select(behavior => behavior.GetType()));
    }

    [Fact]
    public void The_host_runs_the_import_command_through_logging_then_validation()
    {
        using IServiceScope scope = fixture.Factory.Services.CreateScope();

        IPipelineBehavior<ImportReadingsCommand, Result<ImportSummary>>[] behaviors = [.. scope.ServiceProvider
            .GetServices<IPipelineBehavior<ImportReadingsCommand, Result<ImportSummary>>>()];

        Assert.Equal(
            [
                typeof(LoggingBehavior<ImportReadingsCommand, Result<ImportSummary>>),
                typeof(ValidationBehavior<ImportReadingsCommand, Result<ImportSummary>>),
            ],
            behaviors.Select(behavior => behavior.GetType()));
    }
}
