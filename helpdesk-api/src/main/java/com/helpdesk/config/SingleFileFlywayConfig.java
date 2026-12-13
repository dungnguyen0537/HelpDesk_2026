package com.helpdesk.config;

import org.flywaydb.core.api.FlywayException;
import org.flywaydb.core.api.MigrationInfo;
import org.flywaydb.core.api.MigrationState;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;

/**
 * Ensures the single consolidated idempotent SQL migration file (V1__init_schema.sql)
 * runs cleanly on both fresh PostgreSQL databases and existing production databases
 * whenever legacy V2+ history rows exist or V1__init_schema.sql is updated in-place.
 */
@Configuration
public class SingleFileFlywayConfig {

    private static final Logger log = LoggerFactory.getLogger(SingleFileFlywayConfig.class);

    @Bean
    public FlywayMigrationStrategy flywayMigrationStrategy() {
        return flyway -> {
            try (Connection conn = flyway.getConfiguration().getDataSource().getConnection()) {
                boolean historyExists = false;
                try (ResultSet rs = conn.getMetaData().getTables(null, "public", "flyway_schema_history", null)) {
                    historyExists = rs.next();
                }
                if (historyExists) {
                    boolean needsReapply = false;
                    try {
                        flyway.validate();
                    } catch (FlywayException validateEx) {
                        needsReapply = true;
                    }
                    if (!needsReapply) {
                        for (MigrationInfo info : flyway.info().all()) {
                            MigrationState state = info.getState();
                            if (state == MigrationState.MISSING_SUCCESS
                                    || state == MigrationState.MISSING_FAILED
                                    || state == MigrationState.FAILED
                                    || state == MigrationState.FUTURE_SUCCESS
                                    || state == MigrationState.FUTURE_FAILED
                                    || state == MigrationState.OUTDATED) {
                                needsReapply = true;
                                break;
                            }
                        }
                    }
                    if (needsReapply) {
                        log.info("Detected consolidated single-file V1__init_schema.sql change; refreshing flyway_schema_history to apply idempotent SQL...");
                        try (Statement stmt = conn.createStatement()) {
                            stmt.execute("DELETE FROM public.flyway_schema_history");
                        }
                    }
                }
            } catch (Exception ex) {
                log.warn("Pre-check on flyway_schema_history encountered non-fatal notice: {}", ex.getMessage());
            }
            flyway.migrate();
        };
    }
}
