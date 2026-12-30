package com.livingdocs.identity.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateWorkspaceRequest(
        @Size(min = 2, max = 100, message = "Workspace name must be between 2 and 100 characters")
        String name,

        @Pattern(
                regexp = "^[a-z0-9-]{3,100}$",
                message = "Slug must match ^[a-z0-9-]{3,100}$"
        )
        String slug
) {
}
