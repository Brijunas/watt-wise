using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;

using Microsoft.Extensions.DependencyInjection;

using Serilog.Core;
using Serilog.Events;

using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

/// <summary>
/// security.md "Nothing echoed or logged": a submitted kWh, power or field name reaches no log line and no span, even with every
/// logger at its most verbose, and no refusal repeats it. The controls prove the capture sees the host's own database and request work.
/// </summary>
public class ConsumptionImportLeakTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    private const string SentinelKwh = "123456.789";
    private const string SentinelPower = "77.777";
    private const string SentinelField = "sentinelFieldQwerty";

    private static readonly string[] Sentinels = [SentinelKwh, SentinelPower, SentinelField];

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static string TextOf(LogEvent logEvent) =>
        $"{logEvent.RenderMessage()} {string.Join(" ", logEvent.Properties.Select(property => $"{property.Key}={property.Value}"))} {logEvent.Exception}";

    private static string TextOf(Activity activity) =>
        $"{activity.Source.Name} {activity.DisplayName} {string.Join(" ", activity.TagObjects.Select(tag => $"{tag.Key}={tag.Value}"))} "
        + string.Join(" ", activity.Events.Select(item => $"{item.Name} {string.Join(" ", item.Tags.Select(tag => $"{tag.Key}={tag.Value}"))}"))
        + $" {string.Join(" ", activity.Baggage.Select(item => $"{item.Key}={item.Value}"))}";

    [Fact]
    public async Task A_submitted_value_or_field_name_appears_in_no_log_line_span_or_refusal_even_at_the_most_verbose_level()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer);
        LogEventCollector logs = new();
        ConcurrentQueue<Activity> spans = new();
        using ActivityListener listener = new()
        {
            ShouldListenTo = _ => true,
            Sample = (ref ActivityCreationOptions<ActivityContext> _) => ActivitySamplingResult.AllDataAndRecorded,
            ActivityStopped = spans.Enqueue,
        };
        ActivitySource.AddActivityListener(listener);
        Dictionary<string, string?> verbose = new()
        {
            ["Serilog:MinimumLevel:Default"] = "Verbose",
            ["Serilog:MinimumLevel:Override:Microsoft.AspNetCore"] = "Verbose",
            ["Serilog:MinimumLevel:Override:Microsoft.EntityFrameworkCore"] = "Verbose",
            ["Serilog:MinimumLevel:Override:Npgsql"] = "Verbose",
            ["Serilog:MinimumLevel:Override:System.Net.Http.HttpClient"] = "Verbose",
        };
        using HttpClient client = fixture.CreateClientWith(services => services.AddSingleton<ILogEventSink>(logs), verbose);
        client.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", bearer);
        string valid = ImportApi.Body([ImportApi.Series("P+", 15, "2026-01-01T00:00:00Z", $"{SentinelKwh},2", "1")], power: SentinelPower);
        string[] bodies =
        [
            valid,
            valid.Replace("\"dryRun\":false", "\"dryRun\":true"),
            valid.Replace("\"dryRun\":false", $"\"dryRun\":false,\"{SentinelField}\":{SentinelKwh}"),
            valid.Replace(SentinelKwh, $"-{SentinelKwh}"),
        ];

        // Every request carries its own trace id: activity listeners and the log sink see every host of the process, so only these count.
        List<string> traceIds = [];
        List<string> refusals = [];
        foreach (string body in bodies)
        {
            ActivityTraceId traceId = ActivityTraceId.CreateRandom();
            traceIds.Add(traceId.ToHexString());
            using HttpRequestMessage request = new(HttpMethod.Post, $"{ConsumptionApi.Path}/{id}/imports")
            {
                Content = new StringContent(body, System.Text.Encoding.UTF8, "application/json"),
            };
            request.Headers.Add("traceparent", $"00-{traceId.ToHexString()}-{ActivitySpanId.CreateRandom().ToHexString()}-01");
            using HttpResponseMessage response = await client.SendAsync(request, Token);
            if (response.StatusCode == HttpStatusCode.BadRequest)
            {
                refusals.Add(await response.Content.ReadAsStringAsync(Token));
            }
        }

        // The server spans end and the request lines are written after the responses are sent.
        await Poll.UntilAsync(
            () => spans.Count(span => span.Kind == ActivityKind.Server && traceIds.Contains(span.TraceId.ToHexString())) >= bodies.Length ? "done" : null,
            "the four server spans of the imports",
            Token);
        await Poll.UntilAsync(
            () => logs.Snapshot().Count(item => item.TraceId is { } traceId && traceIds.Contains(traceId.ToHexString()) && item.RenderMessage().Contains("responded", StringComparison.Ordinal)) >= bodies.Length ? "done" : null,
            "the four request lines of the imports",
            Token);
        string logText = string.Join("\n", logs.Snapshot().Where(item => item.TraceId is { } traceId && traceIds.Contains(traceId.ToHexString())).Select(TextOf));
        string spanText = string.Join("\n", spans.ToArray().Where(span => traceIds.Contains(span.TraceId.ToHexString())).Select(TextOf));
        Assert.Contains("FOR UPDATE", logText, StringComparison.Ordinal);
        Assert.Contains("FOR UPDATE", spanText, StringComparison.Ordinal);
        Assert.Equal(2, refusals.Count);

        string[] hits =
        [
            .. Sentinels.Where(sentinel => logText.Contains(sentinel, StringComparison.Ordinal)).Select(sentinel => $"log:{sentinel}"),
            .. Sentinels.Where(sentinel => spanText.Contains(sentinel, StringComparison.Ordinal)).Select(sentinel => $"span:{sentinel}"),
            .. Sentinels.Where(sentinel => refusals.Any(refusal => refusal.Contains(sentinel, StringComparison.Ordinal))).Select(sentinel => $"refusal:{sentinel}"),
        ];
        Assert.Equal(string.Empty, string.Join(",", hits));
    }
}
