package com.livingdocs.identity.controller;

import com.livingdocs.identity.config.JwtProperties;
import com.livingdocs.identity.config.SecurityConfig;
import com.livingdocs.identity.dto.WorkspaceInvitationResponse;
import com.livingdocs.identity.dto.WorkspaceMemberResponse;
import com.livingdocs.identity.dto.WorkspaceResponse;
import com.livingdocs.identity.entity.InvitationStatus;
import com.livingdocs.identity.entity.WorkspaceMember;
import com.livingdocs.identity.exception.GlobalExceptionHandler;
import com.livingdocs.identity.repository.WorkspaceMemberRepository;
import com.livingdocs.identity.repository.WorkspaceRepository;
import com.livingdocs.identity.security.AuthenticatedUser;
import com.livingdocs.identity.security.JwtAuthenticationFilter;
import com.livingdocs.identity.security.JwtService;
import com.livingdocs.identity.security.TokenRevocationStore;
import com.livingdocs.identity.security.WorkspaceSecurityService;
import com.livingdocs.identity.service.WorkspaceService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = WorkspaceController.class)
@Import({
        SecurityConfig.class,
        JwtAuthenticationFilter.class,
        WorkspaceSecurityService.class,
        GlobalExceptionHandler.class,
        WorkspaceControllerSecurityTest.TestJwtConfig.class
})
class WorkspaceControllerSecurityTest {

    private static final String TEST_SECRET = "dev-livingdocs-jwt-secret-key-min-32-chars-2026";

    @TestConfiguration
    static class TestJwtConfig {
        @Bean
        JwtService jwtService() {
            JwtProperties props = new JwtProperties();
            props.setSecret(TEST_SECRET);
            props.setAccessExpirationMs(900_000L);
            props.setRefreshExpirationMs(604_800_000L);
            return new JwtService(props);
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private WorkspaceService workspaceService;

    @MockitoBean
    private WorkspaceRepository workspaceRepository;

    @MockitoBean
    private WorkspaceMemberRepository workspaceMemberRepository;

    @MockitoBean
    private TokenRevocationStore tokenRevocationStore;

    @Test
    void unauthenticatedRequestsAreRejectedWith401() throws Exception {
        mockMvc.perform(get("/api/v1/workspaces"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void nonMemberCannotAccessWorkspaceAndMissingWorkspaceReturns404() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID wsId = UUID.randomUUID();
        UUID missingWsId = UUID.randomUUID();
        JwtService.IssuedToken token = jwtService.generateAccessToken(userId, wsId, "DEVELOPER");

        when(tokenRevocationStore.isAccessTokenRevoked(token.jti())).thenReturn(false);
        when(workspaceRepository.existsById(wsId)).thenReturn(true);
        when(workspaceMemberRepository.existsByWorkspaceIdAndUserId(wsId, userId)).thenReturn(false);
        when(workspaceRepository.existsById(missingWsId)).thenReturn(false);

        mockMvc.perform(get("/api/v1/workspaces/{wsId}", wsId)
                        .header("Authorization", "Bearer " + token.token()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("forbidden"));

        mockMvc.perform(get("/api/v1/workspaces/{wsId}", missingWsId)
                        .header("Authorization", "Bearer " + token.token()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("workspace_not_found"));
    }

    @Test
    void developerCanReadWorkspaceButCannotPerformAdminRbacActions() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID wsId = UUID.randomUUID();
        UUID targetUserId = UUID.randomUUID();
        JwtService.IssuedToken token = jwtService.generateAccessToken(userId, wsId, "DEVELOPER");

        WorkspaceMember devMembership = member(wsId, userId, "DEVELOPER");
        when(tokenRevocationStore.isAccessTokenRevoked(token.jti())).thenReturn(false);
        when(workspaceRepository.existsById(wsId)).thenReturn(true);
        when(workspaceMemberRepository.existsByWorkspaceIdAndUserId(wsId, userId)).thenReturn(true);
        when(workspaceMemberRepository.findByWorkspaceIdAndUserId(wsId, userId))
                .thenReturn(Optional.of(devMembership));
        when(workspaceService.getWorkspace(any(AuthenticatedUser.class), eq(wsId)))
                .thenReturn(new WorkspaceResponse(
                        wsId, "Core", "core", "FREE", "DEVELOPER",
                        100_000L, 0L, UUID.randomUUID(), Instant.now(), Instant.now()));

        mockMvc.perform(get("/api/v1/workspaces/{wsId}", wsId)
                        .header("Authorization", "Bearer " + token.token()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.role").value("DEVELOPER"));

        mockMvc.perform(put("/api/v1/workspaces/{wsId}", wsId)
                        .header("Authorization", "Bearer " + token.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Renamed\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/workspaces/{wsId}/members/invite", wsId)
                        .header("Authorization", "Bearer " + token.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"new@livingdocs.dev\",\"role\":\"STAFF\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/workspaces/{wsId}/members/{userId}/role", wsId, targetUserId)
                        .header("Authorization", "Bearer " + token.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"MANAGER\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/v1/workspaces/{wsId}", wsId)
                        .header("Authorization", "Bearer " + token.token()))
                .andExpect(status().isForbidden());
    }

    @Test
    void techLeadCanListInvitationsWhileAdminCanInviteChangeRoleAndDelete() throws Exception {
        UUID techLeadId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        UUID targetUserId = UUID.randomUUID();
        UUID wsId = UUID.randomUUID();

        JwtService.IssuedToken techLeadToken = jwtService.generateAccessToken(techLeadId, wsId, "TECH_LEAD");
        JwtService.IssuedToken adminToken = jwtService.generateAccessToken(adminId, wsId, "ADMIN");

        when(tokenRevocationStore.isAccessTokenRevoked(any())).thenReturn(false);
        when(workspaceRepository.existsById(wsId)).thenReturn(true);
        when(workspaceMemberRepository.findByWorkspaceIdAndUserId(wsId, techLeadId))
                .thenReturn(Optional.of(member(wsId, techLeadId, "TECH_LEAD")));
        when(workspaceMemberRepository.findByWorkspaceIdAndUserId(wsId, adminId))
                .thenReturn(Optional.of(member(wsId, adminId, "ADMIN")));

        when(workspaceService.listInvitations(wsId)).thenReturn(List.of());
        mockMvc.perform(get("/api/v1/workspaces/{wsId}/invitations", wsId)
                        .header("Authorization", "Bearer " + techLeadToken.token()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        when(workspaceService.inviteMember(any(AuthenticatedUser.class), eq(wsId), any()))
                .thenReturn(new WorkspaceInvitationResponse(
                        UUID.randomUUID(), wsId, "staff@livingdocs.dev", "STAFF",
                        InvitationStatus.PENDING, adminId, "tok", Instant.now().plusSeconds(3600),
                        null, Instant.now()));
        mockMvc.perform(post("/api/v1/workspaces/{wsId}/members/invite", wsId)
                        .header("Authorization", "Bearer " + adminToken.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"staff@livingdocs.dev\",\"role\":\"STAFF\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.role").value("STAFF"));

        when(workspaceService.updateMemberRole(eq(wsId), eq(targetUserId), any()))
                .thenReturn(new WorkspaceMemberResponse(
                        targetUserId, "Member", "staff@livingdocs.dev", "MANAGER", null, Instant.now()));
        mockMvc.perform(patch("/api/v1/workspaces/{wsId}/members/{userId}/role", wsId, targetUserId)
                        .header("Authorization", "Bearer " + adminToken.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"MANAGER\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.role").value("MANAGER"));

        mockMvc.perform(delete("/api/v1/workspaces/{wsId}", wsId)
                        .header("Authorization", "Bearer " + adminToken.token()))
                .andExpect(status().isNoContent());
    }

    private WorkspaceMember member(UUID wsId, UUID userId, String role) {
        WorkspaceMember m = new WorkspaceMember();
        m.setId(UUID.randomUUID());
        m.setWorkspaceId(wsId);
        m.setUserId(userId);
        m.setRole(role);
        return m;
    }
}
