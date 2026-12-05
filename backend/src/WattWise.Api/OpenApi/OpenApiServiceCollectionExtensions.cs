using System.Text.Json.Nodes;

using Microsoft.AspNetCore.Authorization;
using Microsoft.OpenApi;

using WattWise.Api.Json;
using WattWise.Domain.Consumption;

namespace WattWise.Api.OpenApi;

public static class OpenApiServiceCollectionExtensions
{
    private const string BearerScheme = "Bearer";

    /// <summary>The operations of the readings endpoints, whose query values are bound as text and described here.</summary>
    private static readonly HashSet<string> ReadingOperationNames =
    [
        "ListConsumptionReadings",
        "AddConsumptionReading",
        "EditConsumptionReading",
        "DeleteConsumptionReading",
        "DeleteConsumptionReadingRange",
    ];

    /// <summary>Registers the "v1" OpenAPI document, served at /openapi/v1.json.</summary>
    public static IServiceCollection AddApiOpenApi(this IServiceCollection services)
    {
        services.AddOpenApi("v1", options =>
        {
            // 3.0 is a version the client generator's parser reads.
            options.OpenApiVersion = OpenApiSpecVersion.OpenApi3_0;
            options.AddDocumentTransformer((document, _, _) =>
            {
                document.Info.Title = "Watt-Wise API";
                document.Info.Version = "v1";
                document.Components ??= new OpenApiComponents();
                document.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
                document.Components.SecuritySchemes[BearerScheme] = new OpenApiSecurityScheme
                {
                    Type = SecuritySchemeType.Http,
                    Scheme = "bearer",
                    BearerFormat = "JWT",
                    Description = "The access token from sign-in or refresh.",
                };
                return Task.CompletedTask;
            });
            options.AddSchemaTransformer((schema, context, _) =>
            {
                // The enums have their own JSON converters (exact strings), which the schema generator can't see.
                if (context.JsonTypeInfo.Type == typeof(EnergyType))
                {
                    SetStringEnum(schema, EnergyTypeCodes.PPlus, EnergyTypeCodes.PMinus);
                }
                else if (context.JsonTypeInfo.Type == typeof(ReadingSource))
                {
                    SetStringEnum(schema, ReadingSourceJsonConverter.Imported, ReadingSourceJsonConverter.Manual);
                }
                else if (context.JsonTypeInfo.Type == typeof(ConflictPolicy))
                {
                    SetStringEnum(schema, ConflictPolicyJsonConverter.Overwrite, ConflictPolicyJsonConverter.FillMissing);
                }
                else if (context.JsonTypeInfo.Type == typeof(ReadingQuality))
                {
                    SetStringEnum(schema, ReadingQualityJsonConverter.Measured, ReadingQualityJsonConverter.Estimated);
                }
                else if (context.JsonTypeInfo.Type == typeof(ManualReadingOutcome))
                {
                    SetStringEnum(
                        schema,
                        ManualReadingOutcomeJsonConverter.Added,
                        ManualReadingOutcomeJsonConverter.Replaced,
                        ManualReadingOutcomeJsonConverter.Unchanged);
                }

                return Task.CompletedTask;
            });
            options.AddOperationTransformer((operation, context, _) =>
            {
                // Mark the operations that need a signed-in caller; the operations that opt out with AllowAnonymous() stay unmarked.
                IList<object> metadata = context.Description.ActionDescriptor.EndpointMetadata;
                if (metadata.OfType<IAuthorizeData>().Any() && !metadata.OfType<IAllowAnonymous>().Any())
                {
                    operation.Security ??= [];
                    operation.Security.Add(new OpenApiSecurityRequirement
                    {
                        [new OpenApiSecuritySchemeReference(BearerScheme, context.Document)] = [],
                    });
                }

                // The readings' query values are bound as text (the validators report a bad one), so say what they are: the energy
                // type is one of the two codes, and the range and the key are required.
                string? endpointName = metadata.OfType<IEndpointNameMetadata>().FirstOrDefault()?.EndpointName;
                foreach (OpenApiParameter parameter in endpointName is not null && ReadingOperationNames.Contains(endpointName)
                    ? operation.Parameters?.OfType<OpenApiParameter>() ?? []
                    : [])
                {
                    if (parameter.In != ParameterLocation.Query)
                    {
                        continue;
                    }

                    if (parameter.Name == "energyType")
                    {
                        OpenApiSchema schema = new();
                        SetStringEnum(schema, EnergyTypeCodes.PPlus, EnergyTypeCodes.PMinus);
                        parameter.Schema = schema;
                    }

                    if (parameter.Name is "energyType" or "from" or "to" or "startUtc")
                    {
                        parameter.Required = true;
                    }
                }

                return Task.CompletedTask;
            });
        });
        return services;
    }

    private static void SetStringEnum(OpenApiSchema schema, params string[] values)
    {
        schema.Type = JsonSchemaType.String;
        schema.Enum = [.. values.Select(value => (JsonNode)JsonValue.Create(value))];
    }
}
