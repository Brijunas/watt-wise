using Mediator;

using Microsoft.Extensions.DependencyInjection;

using WattWise.Application.Consumption;
using WattWise.Application.Tests.Accounts;
using WattWise.Application.Tests.Pipeline;
using WattWise.Domain.Consumption;

namespace WattWise.Application.Tests.Consumption;

/// <summary>The real generated mediator and production behaviors with the consumption ports faked.</summary>
internal sealed class ConsumptionHost : IDisposable
{
    private readonly PipelineHost _host;

    public ConsumptionHost()
    {
        Calls = [];
        Objects = new InMemoryConsumptionObjects(Calls);
        UnitOfWork = new ScriptedConsumptionUnitOfWork(Objects, Calls);
        Queries = new FakeConsumptionQueries();
        Readings = new InMemoryReadings(Calls);
        _host = new PipelineHost(services =>
        {
            services.AddSingleton<IConsumptionObjectRepository>(Objects);
            services.AddSingleton<IUnitOfWork>(UnitOfWork);
            services.AddSingleton<IConsumptionQueries>(Queries);
            services.AddSingleton<IReadingRepository>(Readings);
            services.AddSingleton<ITransactionRunner>(new RecordingTransactionRunner(Calls));
        });
    }

    /// <summary>Every port call in order: <c>Begin</c>, <c>Lock</c>, <c>Get</c>, <c>Read</c>, <c>Replace</c>, <c>Save</c>, <c>Commit</c> or <c>Rollback</c>.</summary>
    public List<string> Calls { get; }

    public InMemoryReadings Readings { get; }

    public InMemoryConsumptionObjects Objects { get; }

    public ScriptedConsumptionUnitOfWork UnitOfWork { get; }

    public FakeConsumptionQueries Queries { get; }

    public IMediator Mediator => _host.Mediator;

    /// <summary>An object already stored for the account.</summary>
    public ConsumptionObject Store(Guid accountId, string name, decimal? permittedPowerKw)
    {
        ConsumptionObject stored = ConsumptionObject.Create(accountId, name, permittedPowerKw);
        Objects.Stored.Add(stored);
        return stored;
    }

    /// <summary>The account's stored objects as <c>name|power</c> joined with a comma, in the order stored.</summary>
    public string StoredOf(Guid accountId) =>
        string.Join(
            ",",
            Objects.Stored.Where(stored => stored.AccountId == accountId)
                .Select(stored => $"{stored.Name}|{stored.PermittedPowerKw?.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? "none"}"));

    public void Dispose() => _host.Dispose();
}
