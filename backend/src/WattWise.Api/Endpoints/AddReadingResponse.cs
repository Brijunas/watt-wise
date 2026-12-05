using System.Text.Json.Serialization;

using WattWise.Api.Json;
using WattWise.Domain.Consumption;

namespace WattWise.Api.Endpoints;

/// <summary>What adding a reading did.</summary>
/// <param name="Outcome"><c>"added"</c> (201), <c>"replaced"</c> or <c>"unchanged"</c> (200).</param>
/// <param name="Reading">The reading written; <c>null</c> when the outcome is <c>"unchanged"</c>.</param>
public sealed record AddReadingResponse(
    [property: JsonConverter(typeof(ManualReadingOutcomeJsonConverter))] ManualReadingOutcome Outcome,
    ReadingResponse? Reading);
