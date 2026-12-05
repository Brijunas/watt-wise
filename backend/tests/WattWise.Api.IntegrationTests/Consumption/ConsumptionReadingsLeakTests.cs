using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;

using Microsoft.Extensions.DependencyInjection;

using Serilog.Core;
using Serilog.Events;

using WattWise.Api.IntegrationTests.Accounts;

namespace WattWise.Api.IntegrationTests.Consumption;

/// <summary>
/// security.md "Nothing echoed or logged": a submitted kWh or field name of the readings endpoints reaches no log line and no span,
/// even with every logger at its most verbose, and no refusal repeats it or a bad query value. A control proves the capture sees the
/// host's own database work.
/// </summary>
public class ConsumptionReadingsLeakTests(AccountsApiFixture fixture) : IClassFixture<AccountsApiFixture>
{
    private const string SentinelKwh = "123456.789";
    private const string SentinelField = "sentinelFieldQwerty";
    private const string SentinelQuery = "sentinelQueryQwerty";

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static string TextOf(LogEvent logEvent) =>
        $"{logEvent.RenderMessage()} {string.Join(" ", logEvent.Properties.Select(property => $"{property.Key}={property.Value}"))} {logEvent.Exception}";

    private static string TextOf(Activity activity) =>
        $"{activity.Source.Name} {activity.DisplayName} {string.Join(" ", activity.TagObjects.Select(tag => $"{tag.Key}={tag.Value}"))} "
        + string.Join(" ", activity.Events.Select(item => $"{item.Name} {string.Join(" ", item.Tags.Select(tag => $"{tag.Key}={tag.Value}"))}"))
        + $" {string.Join(" ", activity.Baggage.Select(item => $"{item.Key}={item.Value}"))}";

    /// <summary>Sends the requests with every logger verbose and returns what the requests' own log lines and spans say, and the 400 bodies.</summary>
    private async Task<(string LogText, string SpanText, List<string> Refusals)> SendAsync(
        string bearer, params (HttpMethod Method, string Url, string? Body)[] calls)
    {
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

        // Every request carries its own trace id: activity listeners and the log sink see every host of the process, so only these count.
        List<string> traceIds = [];
        List<string> refusals = [];
        foreach ((HttpMethod method, string url, string? body) in calls)
        {
            ActivityTraceId traceId = ActivityTraceId.CreateRandom();
            traceIds.Add(traceId.ToHexString());
            using HttpRequestMessage request = new(method, url);
            if (body is not null)
            {
                request.Content = new StringContent(body, System.Text.Encoding.UTF8, "application/json");
            }

            request.Headers.Add("traceparent", $"00-{traceId.ToHexString()}-{ActivitySpanId.CreateRandom().ToHexString()}-01");
            using HttpResponseMessage response = await client.SendAsync(request, Token);
            if (response.StatusCode == HttpStatusCode.BadRequest)
            {
                refusals.Add(await response.Content.ReadAsStringAsync(Token));
            }
        }

        await Poll.UntilAsync(
            () => spans.Count(span => span.Kind == ActivityKind.Server && traceIds.Contains(span.TraceId.ToHexString())) >= calls.Length ? "done" : null,
            "the server spans of the requests",
            Token);
        await Poll.UntilAsync(
            () => logs.Snapshot().Count(item => item.TraceId is { } traceId && traceIds.Contains(traceId.ToHexString()) && item.RenderMessage().Contains("responded", StringComparison.Ordinal)) >= calls.Length ? "done" : null,
            "the request lines of the requests",
            Token);
        return (
            string.Join("\n", logs.Snapshot().Where(item => item.TraceId is { } traceId && traceIds.Contains(traceId.ToHexString())).Select(TextOf)),
            string.Join("\n", spans.ToArray().Where(span => traceIds.Contains(span.TraceId.ToHexString())).Select(TextOf)),
            refusals);
    }

    [Fact]
    public async Task The_capture_sees_the_object_lock_of_a_write_in_the_log_and_the_span_and_a_400_body()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer);
        string readings = $"{ConsumptionApi.Path}/{id}/readings";

        (string logText, string spanText, List<string> refusals) = await SendAsync(
            bearer,
            (HttpMethod.Post, readings, ReadingsApi.AddBody("2026-01-01T00:00:00Z", 60, "1")),
            (HttpMethod.Post, readings, ReadingsApi.AddBody("2026-01-01T00:00:00Z", 60, "-1")));

        Assert.Equal(
            (true, true, 1),
            (logText.Contains("FOR UPDATE", StringComparison.Ordinal), spanText.Contains("FOR UPDATE", StringComparison.Ordinal), refusals.Count));
    }

    [Fact]
    public async Task A_submitted_value_field_name_or_query_value_appears_in_no_log_line_span_or_refusal_even_at_the_most_verbose_level()
    {
        (_, string bearer) = await ConsumptionApi.SignedInAccountAsync(fixture);
        Guid id = await ImportApi.NewObjectAsync(fixture, bearer);
        string readings = $"{ConsumptionApi.Path}/{id}/readings";
        string add = ReadingsApi.AddBody("2026-01-01T00:00:00Z", 60, SentinelKwh);
        string edit = ReadingsApi.EditBody("2026-01-01T00:00:00Z", SentinelKwh);

        (string logText, string spanText, List<string> refusals) = await SendAsync(
            bearer,
            (HttpMethod.Post, readings, add),
            (HttpMethod.Post, readings, add.Replace("\"kwh\":123456.789", "\"kwh\":-123456.789", StringComparison.Ordinal)),
            (HttpMethod.Post, readings, add.Replace("\"kwh\":123456.789", $"\"kwh\":123456.789,\"{SentinelField}\":1", StringComparison.Ordinal)),
            (HttpMethod.Put, readings, edit),
            (HttpMethod.Put, readings, edit.Replace("\"kwh\":123456.789", "\"kwh\":-123456.789", StringComparison.Ordinal)),
            (HttpMethod.Put, readings, edit.Replace("\"kwh\":123456.789", $"\"kwh\":123456.789,\"{SentinelField}\":1", StringComparison.Ordinal)),
            (HttpMethod.Delete, $"{readings}?energyType=P%2B&startUtc={SentinelQuery}", null),
            (HttpMethod.Get, $"{readings}?energyType=P%2B&from={SentinelQuery}&to=2026-01-02&cursor={SentinelQuery}", null));

        // The request line and the server span carry the URL's query string (dates and codes, never a reading), so the query sentinel is
        // checked in the refusals only.
        string[] bodySentinels = [SentinelKwh, SentinelField];
        string[] hits =
        [
            .. bodySentinels.Where(sentinel => logText.Contains(sentinel, StringComparison.Ordinal)).Select(sentinel => $"log:{sentinel}"),
            .. bodySentinels.Where(sentinel => spanText.Contains(sentinel, StringComparison.Ordinal)).Select(sentinel => $"span:{sentinel}"),
            .. new[] { SentinelKwh, SentinelField, SentinelQuery }.Where(sentinel => refusals.Any(refusal => refusal.Contains(sentinel, StringComparison.Ordinal))).Select(sentinel => $"refusal:{sentinel}"),
        ];
        Assert.Equal(string.Empty, string.Join(",", hits));
    }
}
