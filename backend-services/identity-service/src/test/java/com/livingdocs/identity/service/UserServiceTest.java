package com.livingdocs.identity.service;

import com.livingdocs.identity.dto.PushTokenRequest;
import com.livingdocs.identity.dto.UpdateProfileRequest;
import com.livingdocs.identity.dto.UserProfileResponse;
import com.livingdocs.identity.entity.User;
import com.livingdocs.identity.repository.UserRepository;
import com.livingdocs.identity.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;

    private UserService userService;

    @BeforeEach
    void setUp() {
        userService = new UserService(userRepository);
    }

    @Test
    void updateProfileAndPushTokenPersistChanges() {
        UUID userId = UUID.randomUUID();
        UUID workspaceId = UUID.randomUUID();
        AuthenticatedUser principal = new AuthenticatedUser(userId, workspaceId, "OWNER", "jti-1");

        User user = new User();
        user.setId(userId);
        user.setEmail("dev@livingdocs.dev");
        user.setFullName("Dev Old");

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        UserProfileResponse updated = userService.updateProfile(
                principal,
                new UpdateProfileRequest(
                        "Dev New",
                        "https://example.com/avatar.png",
                        Map.of("emailDigest", true, "pushAlerts", false)));

        assertThat(updated.fullName()).isEqualTo("Dev New");
        assertThat(updated.avatarUrl()).isEqualTo("https://example.com/avatar.png");
        assertThat(updated.notificationPreferences()).containsEntry("emailDigest", true);
        assertThat(updated.workspaceId()).isEqualTo(workspaceId);
        assertThat(updated.role()).isEqualTo("OWNER");

        UserProfileResponse withToken = userService.updatePushToken(
                principal,
                new PushTokenRequest("ExponentPushToken[abc123]"));
        assertThat(withToken.expoPushToken()).isEqualTo("ExponentPushToken[abc123]");
    }
}
