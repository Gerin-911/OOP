package com.livingdocs.identity.dto;

public record ApiSuccessResponse<T>(
        boolean success,
        T data
) {
    public static <T> ApiSuccessResponse<T> ok(T data) {
        return new ApiSuccessResponse<>(true, data);
    }
}
