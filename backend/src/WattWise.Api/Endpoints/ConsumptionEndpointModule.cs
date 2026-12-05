using System.Security.Claims;

using Mediator;

using Microsoft.AspNetCore.Http.HttpResults;

using WattWise.Api.ErrorHandling;
using WattWise.Application.Consumption;

namespace WattWise.Api.Endpoints;

/// <summary>The <c>/api/v1/consumption-objects</c> route group: list, create, update and delete the signed-in account's consumption objects.</summary>
public sealed class ConsumptionEndpointModule : IEndpointModule
{
    public void MapEndpoints(IEndpointRouteBuilder group)
    {
        RouteGroupBuilder objects = group.MapGroup("/consumption-objects").WithTags("Consumption");

        objects.MapGet("/", ListObjects)
            .WithName("ListConsumptionObjects")
            .ProducesProblem(StatusCodes.Status401Unauthorized);
        objects.MapPost("/", CreateObject)
            .WithName("CreateConsumptionObject")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status409Conflict);
        objects.MapPut("/{id:guid}", UpdateObject)
            .WithName("UpdateConsumptionObject")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);
        objects.MapDelete("/{id:guid}", DeleteObject)
            .WithName("DeleteConsumptionObject")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound);
    }

    private static async Task<Results<Ok<IReadOnlyList<ConsumptionObjectResponse>>, ProblemHttpResult, ValidationProblem>> ListObjects(
        ClaimsPrincipal user, ISender sender, CancellationToken cancellationToken)
    {
        if (!AccessTokenClaims.TryGetAccountId(user, out Guid accountId))
        {
            return TypedResults.Problem(statusCode: StatusCodes.Status401Unauthorized);
        }

        Application.Results.Result<IReadOnlyList<ConsumptionObjectSummary>> result = await sender.Send(
            new ListConsumptionObjectsQuery(accountId), cancellationToken);
        return result.ToHttpResult(objects => TypedResults.Ok<IReadOnlyList<ConsumptionObjectResponse>>(
            [.. objects.Select(ToResponse)]));
    }

    // The body is optional so that a missing one is a validation error like an empty one.
    private static async Task<Results<Created<ConsumptionObjectResponse>, ProblemHttpResult, ValidationProblem>> CreateObject(
        CreateConsumptionObjectRequest? request, ClaimsPrincipal user, ISender sender, CancellationToken cancellationToken)
    {
        if (!AccessTokenClaims.TryGetAccountId(user, out Guid accountId))
        {
            return TypedResults.Problem(statusCode: StatusCodes.Status401Unauthorized);
        }

        Application.Results.Result<ConsumptionObjectSummary> result = await sender.Send(
            new CreateConsumptionObjectCommand(accountId, request?.Name, request?.PermittedPowerKw), cancellationToken);

        // No Location: there is no endpoint that reads one object.
        return result.ToHttpResult(created => TypedResults.Created((string?)null, ToResponse(created)));
    }

    private static async Task<Results<Ok<ConsumptionObjectResponse>, ProblemHttpResult, ValidationProblem>> UpdateObject(
        Guid id, UpdateConsumptionObjectRequest? request, ClaimsPrincipal user, ISender sender, CancellationToken cancellationToken)
    {
        if (!AccessTokenClaims.TryGetAccountId(user, out Guid accountId))
        {
            return TypedResults.Problem(statusCode: StatusCodes.Status401Unauthorized);
        }

        Application.Results.Result<ConsumptionObjectSummary> result = await sender.Send(
            new UpdateConsumptionObjectCommand(accountId, id, request?.Name, request?.PermittedPowerKw), cancellationToken);
        return result.ToHttpResult(updated => TypedResults.Ok(ToResponse(updated)));
    }

    private static async Task<Results<NoContent, ProblemHttpResult, ValidationProblem>> DeleteObject(
        Guid id, ClaimsPrincipal user, ISender sender, CancellationToken cancellationToken)
    {
        if (!AccessTokenClaims.TryGetAccountId(user, out Guid accountId))
        {
            return TypedResults.Problem(statusCode: StatusCodes.Status401Unauthorized);
        }

        Application.Results.Result<Unit> result = await sender.Send(new DeleteConsumptionObjectCommand(accountId, id), cancellationToken);
        return result.ToHttpResult(_ => TypedResults.NoContent());
    }

    private static ConsumptionObjectResponse ToResponse(ConsumptionObjectSummary summary)
    {
        return new ConsumptionObjectResponse(summary.Id, summary.Name, summary.PermittedPowerKw);
    }
}
