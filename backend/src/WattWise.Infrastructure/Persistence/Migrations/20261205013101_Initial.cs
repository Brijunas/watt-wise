using System;
using Microsoft.EntityFrameworkCore.Migrations;
using NodaTime;

#nullable disable

namespace WattWise.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261205013101_Initial : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.EnsureSchema(
            name: "app");

        migrationBuilder.CreateTable(
            name: "accounts",
            schema: "app",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                preferred_language = table.Column<string>(type: "text", nullable: false),
                created_at = table.Column<Instant>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_accounts", x => x.id);
            });

        migrationBuilder.CreateTable(
            name: "permissions",
            schema: "app",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                name = table.Column<string>(type: "text", nullable: false),
                description = table.Column<string>(type: "text", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_permissions", x => x.id);
            });

        migrationBuilder.CreateTable(
            name: "roles",
            schema: "app",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                name = table.Column<string>(type: "text", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_roles", x => x.id);
            });

        migrationBuilder.CreateTable(
            name: "consumption_objects",
            schema: "app",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                account_id = table.Column<Guid>(type: "uuid", nullable: false),
                name = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: false),
                normalized_name = table.Column<string>(type: "text", nullable: false),
                permitted_power_kw = table.Column<decimal>(type: "numeric", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_consumption_objects", x => x.id);
                table.ForeignKey(
                    name: "fk_consumption_objects_accounts_account_id",
                    column: x => x.account_id,
                    principalSchema: "app",
                    principalTable: "accounts",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "email_requests",
            schema: "app",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                kind = table.Column<string>(type: "text", nullable: false),
                account_id = table.Column<Guid>(type: "uuid", nullable: true),
                email = table.Column<string>(type: "text", nullable: true),
                status = table.Column<string>(type: "text", nullable: false),
                attempt_count = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                next_attempt_at = table.Column<Instant>(type: "timestamp with time zone", nullable: false),
                last_attempt_at = table.Column<Instant>(type: "timestamp with time zone", nullable: true),
                last_error = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                created_at = table.Column<Instant>(type: "timestamp with time zone", nullable: false),
                sent_at = table.Column<Instant>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_email_requests", x => x.id);
                table.CheckConstraint("ck_email_requests_status", "status IN ('pending', 'sending', 'sent', 'superseded', 'failed')");
                table.CheckConstraint("ck_email_requests_target", "num_nonnulls(account_id, email) = 1");
                table.ForeignKey(
                    name: "fk_email_requests_accounts_account_id",
                    column: x => x.account_id,
                    principalSchema: "app",
                    principalTable: "accounts",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "identity_users",
            schema: "app",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                account_id = table.Column<Guid>(type: "uuid", nullable: false),
                email = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                user_name = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                normalized_user_name = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                normalized_email = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                email_confirmed = table.Column<bool>(type: "boolean", nullable: false),
                password_hash = table.Column<string>(type: "text", nullable: true),
                security_stamp = table.Column<string>(type: "text", nullable: true),
                concurrency_stamp = table.Column<string>(type: "text", nullable: true),
                phone_number = table.Column<string>(type: "text", nullable: true),
                phone_number_confirmed = table.Column<bool>(type: "boolean", nullable: false),
                two_factor_enabled = table.Column<bool>(type: "boolean", nullable: false),
                lockout_end = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                lockout_enabled = table.Column<bool>(type: "boolean", nullable: false),
                access_failed_count = table.Column<int>(type: "integer", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_identity_users", x => x.id);
                table.ForeignKey(
                    name: "fk_identity_users_accounts_account_id",
                    column: x => x.account_id,
                    principalSchema: "app",
                    principalTable: "accounts",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "sessions",
            schema: "app",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                account_id = table.Column<Guid>(type: "uuid", nullable: false),
                device_label = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                security_stamp = table.Column<string>(type: "text", nullable: false),
                signed_in_at = table.Column<Instant>(type: "timestamp with time zone", nullable: false),
                last_used_at = table.Column<Instant>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_sessions", x => x.id);
                table.ForeignKey(
                    name: "fk_sessions_accounts_account_id",
                    column: x => x.account_id,
                    principalSchema: "app",
                    principalTable: "accounts",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "account_roles",
            schema: "app",
            columns: table => new
            {
                account_id = table.Column<Guid>(type: "uuid", nullable: false),
                role_id = table.Column<Guid>(type: "uuid", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_account_roles", x => new { x.account_id, x.role_id });
                table.ForeignKey(
                    name: "fk_account_roles_accounts_account_id",
                    column: x => x.account_id,
                    principalSchema: "app",
                    principalTable: "accounts",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
                table.ForeignKey(
                    name: "fk_account_roles_roles_role_id",
                    column: x => x.role_id,
                    principalSchema: "app",
                    principalTable: "roles",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "role_permissions",
            schema: "app",
            columns: table => new
            {
                role_id = table.Column<Guid>(type: "uuid", nullable: false),
                permission_id = table.Column<Guid>(type: "uuid", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_role_permissions", x => new { x.role_id, x.permission_id });
                table.ForeignKey(
                    name: "fk_role_permissions_permissions_permission_id",
                    column: x => x.permission_id,
                    principalSchema: "app",
                    principalTable: "permissions",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
                table.ForeignKey(
                    name: "fk_role_permissions_roles_role_id",
                    column: x => x.role_id,
                    principalSchema: "app",
                    principalTable: "roles",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "readings",
            schema: "app",
            columns: table => new
            {
                object_id = table.Column<Guid>(type: "uuid", nullable: false),
                energy_type = table.Column<string>(type: "character varying(2)", maxLength: 2, nullable: false),
                start_utc = table.Column<Instant>(type: "timestamp with time zone", nullable: false),
                duration_minutes = table.Column<short>(type: "smallint", nullable: false),
                kwh = table.Column<decimal>(type: "numeric(12,3)", nullable: false),
                source = table.Column<string>(type: "text", nullable: false),
                quality = table.Column<string>(type: "text", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_readings", x => new { x.object_id, x.energy_type, x.start_utc });
                table.CheckConstraint("ck_readings_duration", "duration_minutes IN (15, 60)");
                table.CheckConstraint("ck_readings_energy_type", "energy_type IN ('P+', 'P-')");
                table.CheckConstraint("ck_readings_kwh", "kwh >= 0");
                table.CheckConstraint("ck_readings_quality", "quality IN ('measured', 'estimated')");
                table.CheckConstraint("ck_readings_source", "source IN ('imported', 'manual')");
                table.CheckConstraint("ck_readings_start_aligned", "mod(extract(epoch from start_utc), duration_minutes * 60) = 0");
                table.ForeignKey(
                    name: "fk_readings_consumption_objects_object_id",
                    column: x => x.object_id,
                    principalSchema: "app",
                    principalTable: "consumption_objects",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "email_link_tokens",
            schema: "app",
            columns: table => new
            {
                identity_id = table.Column<Guid>(type: "uuid", nullable: false),
                purpose = table.Column<string>(type: "text", nullable: false),
                token_hash = table.Column<byte[]>(type: "bytea", nullable: false),
                expires_at = table.Column<Instant>(type: "timestamp with time zone", nullable: false),
                created_at = table.Column<Instant>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_email_link_tokens", x => new { x.identity_id, x.purpose });
                table.ForeignKey(
                    name: "fk_email_link_tokens_identity_users_identity_id",
                    column: x => x.identity_id,
                    principalSchema: "app",
                    principalTable: "identity_users",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "identity_user_logins",
            schema: "app",
            columns: table => new
            {
                login_provider = table.Column<string>(type: "text", nullable: false),
                provider_key = table.Column<string>(type: "text", nullable: false),
                provider_display_name = table.Column<string>(type: "text", nullable: true),
                user_id = table.Column<Guid>(type: "uuid", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_identity_user_logins", x => new { x.login_provider, x.provider_key });
                table.ForeignKey(
                    name: "fk_identity_user_logins_identity_users_user_id",
                    column: x => x.user_id,
                    principalSchema: "app",
                    principalTable: "identity_users",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "identity_user_tokens",
            schema: "app",
            columns: table => new
            {
                user_id = table.Column<Guid>(type: "uuid", nullable: false),
                login_provider = table.Column<string>(type: "text", nullable: false),
                name = table.Column<string>(type: "text", nullable: false),
                value = table.Column<string>(type: "text", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_identity_user_tokens", x => new { x.user_id, x.login_provider, x.name });
                table.ForeignKey(
                    name: "fk_identity_user_tokens_identity_users_user_id",
                    column: x => x.user_id,
                    principalSchema: "app",
                    principalTable: "identity_users",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "refresh_tokens",
            schema: "app",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                session_id = table.Column<Guid>(type: "uuid", nullable: false),
                token_hash = table.Column<byte[]>(type: "bytea", nullable: false),
                issued_at = table.Column<Instant>(type: "timestamp with time zone", nullable: false),
                expires_at = table.Column<Instant>(type: "timestamp with time zone", nullable: false),
                used_at = table.Column<Instant>(type: "timestamp with time zone", nullable: true),
                xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_refresh_tokens", x => x.id);
                table.ForeignKey(
                    name: "fk_refresh_tokens_sessions_session_id",
                    column: x => x.session_id,
                    principalSchema: "app",
                    principalTable: "sessions",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.InsertData(
            schema: "app",
            table: "permissions",
            columns: new[] { "id", "description", "name" },
            values: new object[] { new Guid("0192e5a0-0000-7000-8000-000000000002"), "Use the admin area.", "admin.access" });

        migrationBuilder.InsertData(
            schema: "app",
            table: "roles",
            columns: new[] { "id", "name" },
            values: new object[] { new Guid("0192e5a0-0000-7000-8000-000000000001"), "Admin" });

        migrationBuilder.InsertData(
            schema: "app",
            table: "role_permissions",
            columns: new[] { "permission_id", "role_id" },
            values: new object[] { new Guid("0192e5a0-0000-7000-8000-000000000002"), new Guid("0192e5a0-0000-7000-8000-000000000001") });

        migrationBuilder.CreateIndex(
            name: "ix_account_roles_role_id",
            schema: "app",
            table: "account_roles",
            column: "role_id");

        migrationBuilder.CreateIndex(
            name: "ix_consumption_objects_account_id_normalized_name",
            schema: "app",
            table: "consumption_objects",
            columns: new[] { "account_id", "normalized_name" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_email_requests_account_id",
            schema: "app",
            table: "email_requests",
            column: "account_id");

        migrationBuilder.CreateIndex(
            name: "ix_email_requests_due",
            schema: "app",
            table: "email_requests",
            columns: new[] { "status", "next_attempt_at" },
            filter: "status IN ('pending', 'sending')");

        migrationBuilder.CreateIndex(
            name: "ix_identity_user_logins_user_id",
            schema: "app",
            table: "identity_user_logins",
            column: "user_id");

        migrationBuilder.CreateIndex(
            name: "ix_identity_users_account_id",
            schema: "app",
            table: "identity_users",
            column: "account_id",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_identity_users_normalized_email",
            schema: "app",
            table: "identity_users",
            column: "normalized_email",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_identity_users_normalized_user_name",
            schema: "app",
            table: "identity_users",
            column: "normalized_user_name",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_permissions_name",
            schema: "app",
            table: "permissions",
            column: "name",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_refresh_tokens_expires_at",
            schema: "app",
            table: "refresh_tokens",
            column: "expires_at");

        migrationBuilder.CreateIndex(
            name: "ix_refresh_tokens_session_id",
            schema: "app",
            table: "refresh_tokens",
            column: "session_id");

        migrationBuilder.CreateIndex(
            name: "ix_refresh_tokens_token_hash",
            schema: "app",
            table: "refresh_tokens",
            column: "token_hash",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_role_permissions_permission_id",
            schema: "app",
            table: "role_permissions",
            column: "permission_id");

        migrationBuilder.CreateIndex(
            name: "ix_roles_name",
            schema: "app",
            table: "roles",
            column: "name",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_sessions_account_id",
            schema: "app",
            table: "sessions",
            column: "account_id");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "account_roles",
            schema: "app");

        migrationBuilder.DropTable(
            name: "email_link_tokens",
            schema: "app");

        migrationBuilder.DropTable(
            name: "email_requests",
            schema: "app");

        migrationBuilder.DropTable(
            name: "identity_user_logins",
            schema: "app");

        migrationBuilder.DropTable(
            name: "identity_user_tokens",
            schema: "app");

        migrationBuilder.DropTable(
            name: "readings",
            schema: "app");

        migrationBuilder.DropTable(
            name: "refresh_tokens",
            schema: "app");

        migrationBuilder.DropTable(
            name: "role_permissions",
            schema: "app");

        migrationBuilder.DropTable(
            name: "identity_users",
            schema: "app");

        migrationBuilder.DropTable(
            name: "consumption_objects",
            schema: "app");

        migrationBuilder.DropTable(
            name: "sessions",
            schema: "app");

        migrationBuilder.DropTable(
            name: "permissions",
            schema: "app");

        migrationBuilder.DropTable(
            name: "roles",
            schema: "app");

        migrationBuilder.DropTable(
            name: "accounts",
            schema: "app");
    }
}
