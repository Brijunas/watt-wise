using System.Security.Claims;

using Mediator;

using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;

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

        // The query values are bound as text, so the validators report a bad one as a field message, not the framework as a bare 400.
        objects.MapGet("/{id:guid}/readings", ListReadings)
            .WithName("ListConsumptionReadings")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound);
        objects.MapPost("/{id:guid}/readings", AddReading)
            .WithName("AddConsumptionReading")
            .Accepts<AddReadingRequest>("application/json")
            .Produces<AddReadingResponse>(StatusCodes.Status201Created)
            .Produces<AddReadingResponse>(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status415UnsupportedMediaType);
        objects.MapPut("/{id:guid}/readings", EditReading)
            .WithName("EditConsumptionReading")
            .Accepts<EditReadingRequest>("application/json")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status415UnsupportedMediaType);
        objects.MapDelete("/{id:guid}/readings", DeleteReading)
            .WithName("DeleteConsumptionReading")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound);
        objects.MapDelete("/{id:guid}/readings/range", DeleteReadingRange)
            .WithName("DeleteConsumptionReadingRange")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound);
    }

    private static async Task<Results<Ok<ReadingsPageResponse>, ProblemHttpResult, ValidationProblem>> ListReadings(
        Guid id,
        [FromQuery(Name = "energyType")] string? energyType,
        [FromQuery(Name = "from")] string? fromDate,
        [FromQuery(Name = "to")] string? toDate,
        [FromQuery(Name = "cursor")] string? cursor,
        ClaimsPrincipal user,
        ISender sender,
        CancellationToken cancellationToken)
    {
        if (!AccessTokenClaims.TryGetAccountId(user, out Guid accountId))
        {
            return TypedResults.Problem(statusCode: StatusCodes.Status401Unauthorized);
        }

        Application.Results.Result<ReadingsPage> result = await sender.Send(
            new ListReadingsQuery(accountId, id, energyType, fromDate, toDate, cursor), cancellationToken);
        return result.ToHttpResult(page => TypedResults.Ok(new ReadingsPageResponse(
            [.. page.Readings.Select(ToResponse)],
            page.NextCursor,
            page.TotalReadings,
            page.FirstStartUtc?.ToDateTimeOffset(),
            page.LastStartUtc?.ToDateTimeOffset())));
    }

    // 201 for a reading added, 200 for one replaced or left alone; TypedResults.Json takes the status at run time and writes no Location.
    private static async Task<Results<JsonHttpResult<AddReadingResponse>, ProblemHttpResult, ValidationProblem>> AddReading(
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

        AddReadingRequest? request = await ReadingBody.ReadAsync<AddReadingRequest>(httpRequest, cancellationToken);
        if (request is null)
        {
            return BadReadingBody();
        }

        AddReadingCommand command = new(
            accountId, id, request.EnergyType, Instant.FromDateTimeOffset(request.StartUtc), request.ResolutionMinutes, request.Kwh, request.ConflictPolicy);
        Application.Results.Result<AddedReading> result = await sender.Send(command, cancellationToken);
        return result.ToHttpResult(added => TypedResults.Json(
            new AddReadingResponse(added.Outcome, added.Reading is null ? null : ToResponse(added.Reading)),
            statusCode: added.Outcome == ManualReadingOutcome.Added ? StatusCodes.Status201Created : StatusCodes.Status200OK));
    }

    private static async Task<Results<Ok<ReadingResponse>, ProblemHttpResult, ValidationProblem>> EditReading(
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

        EditReadingRequest? request = await ReadingBody.ReadAsync<EditReadingRequest>(httpRequest, cancellationToken);
        if (request is null)
        {
            return BadReadingBody();
        }

        Application.Results.Result<ReadingSummary> result = await sender.Send(
            new EditReadingCommand(accountId, id, request.EnergyType, Instant.FromDateTimeOffset(request.StartUtc), request.Kwh), cancellationToken);
        return result.ToHttpResult(reading => TypedResults.Ok(ToResponse(reading)));
    }

    private static async Task<Results<NoContent, ProblemHttpResult, ValidationProblem>> DeleteReading(
        Guid id,
        [FromQuery(Name = "energyType")] string? energyType,
        [FromQuery(Name = "startUtc")] string? startUtc,
        ClaimsPrincipal user,
        ISender sender,
        CancellationToken cancellationToken)
    {
        if (!AccessTokenClaims.TryGetAccountId(user, out Guid accountId))
        {
            return TypedResults.Problem(statusCode: StatusCodes.Status401Unauthorized);
        }

        Application.Results.Result<Unit> result = await sender.Send(
            new DeleteReadingCommand(accountId, id, energyType, startUtc), cancellationToken);
        return result.ToHttpResult(_ => TypedResults.NoContent());
    }

    private static async Task<Results<Ok<DeleteReadingRangeResponse>, ProblemHttpResult, ValidationProblem>> DeleteReadingRange(
        Guid id,
        [FromQuery(Name = "energyType")] string? energyType,
        [FromQuery(Name = "from")] string? fromDate,
        [FromQuery(Name = "to")] string? toDate,
        ClaimsPrincipal user,
        ISender sender,
        CancellationToken cancellationToken)
    {
        if (!AccessTokenClaims.TryGetAccountId(user, out Guid accountId))
        {
            return TypedResults.Problem(statusCode: StatusCodes.Status401Unauthorized);
        }

        Application.Results.Result<int> result = await sender.Send(
            new DeleteReadingRangeCommand(accountId, id, energyType, fromDate, toDate), cancellationToken);
        return result.ToHttpResult(deleted => TypedResults.Ok(new DeleteReadingRangeResponse(deleted)));
    }

    private static ProblemHttpResult BadReadingBody()
    {
        return TypedResults.Problem(statusCode: StatusCodes.Status400BadRequest, detail: "The body is not a valid reading.");
    }

    private static ReadingResponse ToResponse(ReadingSummary reading)
    {
        return new ReadingResponse(reading.StartUtc.ToDateTimeOffset(), reading.ResolutionMinutes, reading.Kwh, reading.Source, reading.Quality);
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

        ImportReadingsRequest? request = await ReadingBody.ReadAsync<ImportReadingsRequest>(httpRequest, cancellationToken);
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
