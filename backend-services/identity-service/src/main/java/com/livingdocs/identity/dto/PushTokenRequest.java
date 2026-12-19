package com.livingdocs.identity.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PushTokenRequest(
        @NotBlank(message = "expoPushToken is required")
        @Size(max = 255, message = "expoPushToken is too long")
        String expoPushToken
) {
}
