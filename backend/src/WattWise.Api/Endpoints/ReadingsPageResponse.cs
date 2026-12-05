using System.Text.Json.Serialization;

namespace WattWise.Api.Endpoints;

/// <summary>One page of readings, oldest first.</summary>
/// <param name="Readings">At most 1000 readings.</param>
/// <param name="NextCursor">Opaque; send it back as <c>cursor</c> with the same range for the next page. <c>null</c> on the last page.</param>
/// <param name="TotalReadings">The readings in the whole range.</param>
/// <param name="FirstStartUtc">The earliest stored start of the energy type over all time; <c>null</c> when there is none.</param>
/// <param name="LastStartUtc">The latest stored start of the energy type over all time; <c>null</c> when there is none.</param>
public sealed record ReadingsPageResponse(
    IReadOnlyList<ReadingResponse> Readings,
    string? NextCursor,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] int TotalReadings,
    DateTimeOffset? FirstStartUtc,
    DateTimeOffset? LastStartUtc);
