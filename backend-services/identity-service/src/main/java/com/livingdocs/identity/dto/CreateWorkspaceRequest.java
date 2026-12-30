package com.livingdocs.identity.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateWorkspaceRequest(
        @NotBlank(message = "Workspace name is required")
        @Size(min = 2, max = 100, message = "Workspace name must be between 2 and 100 characters")
        String name,

        @NotBlank(message = "Workspace slug is required")
        @Pattern(
                regexp = "^[a-z0-9-]{3,100}$",
                message = "Slug must match ^[a-z0-9-]{3,100}$"
        )
        String slug
) {
}
