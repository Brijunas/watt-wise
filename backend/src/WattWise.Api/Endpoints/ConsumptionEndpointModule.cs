using System.Security.Claims;
using System.Text.Json;

using Mediator;

using Microsoft.AspNetCore.Http.HttpResults;

using NodaTime;

using WattWise.Api.ErrorHandling;
using WattWise.Api.Json;
using WattWise.Application.Consumption;
using WattWise.Domain.Consumption;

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
        objects.MapPost("/{id:guid}/imports", ImportReadings)
            .WithName("ImportConsumptionReadings")
            .Accepts<ImportReadingsRequest>("application/json")
            .Produces<ImportReadingsResponse>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status415UnsupportedMediaType);
    }

    // The handler reads the body itself, so the strict JSON settings apply to this endpoint alone. A body that breaks them is a plain 400:
    // the exception's text is never returned or logged, since it can name a path or a value of the body.
    private static async Task<Results<Ok<ImportReadingsResponse>, ProblemHttpResult, ValidationProblem>> ImportReadings(
        Guid id, HttpRequest httpRequest, ClaimsPrincipal user, ISender sender, CancellationToken cancellationToken)
    {
        if (!AccessTokenClaims.TryGetAccountId(user, out Guid accountId))
        {
            return TypedResults.Problem(statusCode: StatusCodes.Status401Unauthorized);
        }

        if (!httpRequest.HasJsonContentType())
        {
            return TypedResults.Problem(statusCode: StatusCodes.Status415UnsupportedMediaType, detail: "The body must be application/json.");
        }

        ImportReadingsRequest? request;
        try
        {
            request = await JsonSerializer.DeserializeAsync<ImportReadingsRequest>(httpRequest.Body, ImportJsonOptions.Instance, cancellationToken);
        }
        catch (JsonException)
        {
            return BadImportBody();
        }

        if (request is null || request.Series.Any(series => series is null))
        {
            return BadImportBody();
        }

        ImportReadingsCommand command = new(
            accountId,
            id,
            [.. request.Series.Select(series => new ImportSeries(
                series.EnergyType, series.ResolutionMinutes, Instant.FromDateTimeOffset(series.StartUtc), series.Values, series.Estimated))],
            request.PermittedPowerKw,
            request.ConflictPolicy,
            request.DryRun);
        Application.Results.Result<ImportSummary> result = await sender.Send(command, cancellationToken);
        return result.ToHttpResult(summary => TypedResults.Ok(ToResponse(summary)));
    }

    private static ProblemHttpResult BadImportBody()
    {
        return TypedResults.Problem(statusCode: StatusCodes.Status400BadRequest, detail: "The body is not a valid import.");
    }

    private static ImportReadingsResponse ToResponse(ImportSummary summary)
    {
        return new ImportReadingsResponse(
            summary.DryRun,
            summary.NewReadings,
            summary.IdenticalReadings,
            summary.DifferingReadings,
            summary.DifferingManualReadings,
            summary.WrittenReadings,
            [.. summary.Samples.Select(sample => new ImportSampleResponse(
                sample.EnergyType,
                sample.StartUtc.ToDateTimeOffset(),
                sample.ResolutionMinutes,
                sample.StoredKwh,
                sample.FileKwh,
                sample.StoredSource))],
            summary.PermittedPowerChange is { } change ? new PermittedPowerChangeResponse(change.FromKw, change.ToKw) : null);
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
