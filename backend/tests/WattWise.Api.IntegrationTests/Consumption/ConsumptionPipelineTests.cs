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
}
