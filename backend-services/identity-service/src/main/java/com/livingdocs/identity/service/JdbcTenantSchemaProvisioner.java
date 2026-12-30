package com.livingdocs.identity.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.regex.Pattern;

@Component
public class JdbcTenantSchemaProvisioner implements TenantSchemaProvisioner {

    private static final Logger log = LoggerFactory.getLogger(JdbcTenantSchemaProvisioner.class);
    private static final Pattern VALID_TENANT_SCHEMA = Pattern.compile("^tenant_[a-z0-9_]{8,55}$");

    private final JdbcTemplate jdbcTemplate;

    public JdbcTenantSchemaProvisioner(@Autowired(required = false) JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void provisionSchema(String schemaName) {
        if (schemaName == null || !VALID_TENANT_SCHEMA.matcher(schemaName).matches()) {
            throw new IllegalArgumentException("Invalid tenant schema name: " + schemaName);
        }
        if (jdbcTemplate == null) {
            log.debug("JdbcTemplate unavailable; skipping CREATE SCHEMA for {}", schemaName);
            return;
        }
        jdbcTemplate.execute("CREATE SCHEMA IF NOT EXISTS \"" + schemaName + "\"");
        log.info("Provisioned isolated tenant schema {}", schemaName);
    }
}
