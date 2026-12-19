package com.livingdocs.identity.service;

import com.livingdocs.identity.dto.PushTokenRequest;
import com.livingdocs.identity.dto.UpdateProfileRequest;
import com.livingdocs.identity.dto.UserProfileResponse;
import com.livingdocs.identity.entity.User;
import com.livingdocs.identity.exception.ApiException;
import com.livingdocs.identity.repository.UserRepository;
import com.livingdocs.identity.security.AuthenticatedUser;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collections;
import java.util.Map;
import java.util.UUID;

@Service
public class UserService {

    private final UserRepository userRepository;

    public UserService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public UserProfileResponse getCurrentUser(AuthenticatedUser principal) {
        User user = findUserOrThrow(principal.userId());
        return toProfileResponse(user, principal.workspaceId(), principal.role());
    }

    @Transactional
    public UserProfileResponse updateProfile(AuthenticatedUser principal, UpdateProfileRequest request) {
        User user = findUserOrThrow(principal.userId());

        if (request.fullName() != null) {
            String trimmed = request.fullName().trim();
            if (trimmed.isEmpty()) {
                throw new ApiException(
                        HttpStatus.BAD_REQUEST,
                        "invalid_full_name",
                        "Full name must not be blank");
            }
            user.setFullName(trimmed);
        }

        if (request.avatarUrl() != null) {
            String trimmed = request.avatarUrl().trim();
            user.setAvatarUrl(trimmed.isEmpty() ? null : trimmed);
        }

        if (request.notificationPreferences() != null) {
            user.setNotificationPreferences(request.notificationPreferences());
        }

        user = userRepository.save(user);
        return toProfileResponse(user, principal.workspaceId(), principal.role());
    }

    @Transactional
    public UserProfileResponse updatePushToken(AuthenticatedUser principal, PushTokenRequest request) {
        User user = findUserOrThrow(principal.userId());
        user.setExpoPushToken(request.expoPushToken().trim());
        user = userRepository.save(user);
        return toProfileResponse(user, principal.workspaceId(), principal.role());
    }

    private User findUserOrThrow(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "user_not_found",
                        "Authenticated user not found"));
    }

    public static UserProfileResponse toProfileResponse(User user, UUID workspaceId, String role) {
        Map<String, Object> prefs = user.getNotificationPreferences() == null
                ? Collections.emptyMap()
                : Collections.unmodifiableMap(user.getNotificationPreferences());
        return new UserProfileResponse(
                user.getId(),
                user.getEmail(),
                user.getFullName(),
                user.getAvatarUrl(),
                user.getGithubUsername(),
                prefs,
                user.getExpoPushToken(),
                workspaceId,
                role);
    }
}
