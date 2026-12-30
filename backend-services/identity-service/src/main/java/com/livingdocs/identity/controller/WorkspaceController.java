package com.livingdocs.identity.controller;

import com.livingdocs.identity.dto.AcceptInvitationRequest;
import com.livingdocs.identity.dto.ApiSuccessResponse;
import com.livingdocs.identity.dto.CreateWorkspaceRequest;
import com.livingdocs.identity.dto.InviteMemberRequest;
import com.livingdocs.identity.dto.UpdateMemberRoleRequest;
import com.livingdocs.identity.dto.UpdateWorkspaceRequest;
import com.livingdocs.identity.dto.WorkspaceInvitationResponse;
import com.livingdocs.identity.dto.WorkspaceMemberResponse;
import com.livingdocs.identity.dto.WorkspaceResponse;
import com.livingdocs.identity.security.AuthenticatedUser;
import com.livingdocs.identity.service.WorkspaceService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/workspaces")
public class WorkspaceController {

    private final WorkspaceService workspaceService;

    public WorkspaceController(WorkspaceService workspaceService) {
        this.workspaceService = workspaceService;
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiSuccessResponse<List<WorkspaceResponse>>> listWorkspaces(
            @AuthenticationPrincipal AuthenticatedUser principal) {
        return ResponseEntity.ok(ApiSuccessResponse.ok(workspaceService.listWorkspaces(principal)));
    }

    @PostMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiSuccessResponse<WorkspaceResponse>> createWorkspace(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody CreateWorkspaceRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiSuccessResponse.ok(workspaceService.createWorkspace(principal, request)));
    }

    @GetMapping("/{wsId}")
    @PreAuthorize("@workspaceSecurity.isMember(#wsId, authentication)")
    public ResponseEntity<ApiSuccessResponse<WorkspaceResponse>> getWorkspace(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable("wsId") UUID wsId) {
        return ResponseEntity.ok(ApiSuccessResponse.ok(workspaceService.getWorkspace(principal, wsId)));
    }

    @RequestMapping(value = "/{wsId}", method = {RequestMethod.PUT, RequestMethod.PATCH})
    @PreAuthorize("@workspaceSecurity.hasRole(#wsId, authentication, 'ADMIN')")
    public ResponseEntity<ApiSuccessResponse<WorkspaceResponse>> updateWorkspace(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable("wsId") UUID wsId,
            @Valid @RequestBody UpdateWorkspaceRequest request) {
        return ResponseEntity.ok(ApiSuccessResponse.ok(workspaceService.updateWorkspace(principal, wsId, request)));
    }

    @DeleteMapping("/{wsId}")
    @PreAuthorize("@workspaceSecurity.hasRole(#wsId, authentication, 'ADMIN')")
    public ResponseEntity<Void> deleteWorkspace(@PathVariable("wsId") UUID wsId) {
        workspaceService.deleteWorkspace(wsId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{wsId}/members")
    @PreAuthorize("@workspaceSecurity.isMember(#wsId, authentication)")
    public ResponseEntity<ApiSuccessResponse<List<WorkspaceMemberResponse>>> listMembers(
            @PathVariable("wsId") UUID wsId) {
        return ResponseEntity.ok(ApiSuccessResponse.ok(workspaceService.listMembers(wsId)));
    }

    @PostMapping({"/{wsId}/members/invite", "/{wsId}/invitations"})
    @PreAuthorize("@workspaceSecurity.hasRole(#wsId, authentication, 'ADMIN')")
    public ResponseEntity<ApiSuccessResponse<WorkspaceInvitationResponse>> inviteMember(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable("wsId") UUID wsId,
            @Valid @RequestBody InviteMemberRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiSuccessResponse.ok(workspaceService.inviteMember(principal, wsId, request)));
    }

    @GetMapping("/{wsId}/invitations")
    @PreAuthorize("@workspaceSecurity.hasRole(#wsId, authentication, 'TECH_LEAD', 'ADMIN')")
    public ResponseEntity<ApiSuccessResponse<List<WorkspaceInvitationResponse>>> listInvitations(
            @PathVariable("wsId") UUID wsId) {
        return ResponseEntity.ok(ApiSuccessResponse.ok(workspaceService.listInvitations(wsId)));
    }

    @DeleteMapping("/{wsId}/invitations/{invitationId}")
    @PreAuthorize("@workspaceSecurity.hasRole(#wsId, authentication, 'ADMIN')")
    public ResponseEntity<Void> revokeInvitation(
            @PathVariable("wsId") UUID wsId,
            @PathVariable("invitationId") UUID invitationId) {
        workspaceService.revokeInvitation(wsId, invitationId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/invitations/pending")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiSuccessResponse<List<WorkspaceInvitationResponse>>> listPendingInvitations(
            @AuthenticationPrincipal AuthenticatedUser principal) {
        return ResponseEntity.ok(ApiSuccessResponse.ok(
                workspaceService.listPendingInvitationsForCurrentUser(principal)));
    }

    @PostMapping("/invitations/accept")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiSuccessResponse<WorkspaceMemberResponse>> acceptInvitation(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody AcceptInvitationRequest request) {
        return ResponseEntity.ok(ApiSuccessResponse.ok(
                workspaceService.acceptInvitation(principal, request)));
    }

    @RequestMapping(
            value = "/{wsId}/members/{userId}/role",
            method = {RequestMethod.PUT, RequestMethod.PATCH}
    )
    @PreAuthorize("@workspaceSecurity.hasRole(#wsId, authentication, 'ADMIN')")
    public ResponseEntity<ApiSuccessResponse<WorkspaceMemberResponse>> updateMemberRole(
            @PathVariable("wsId") UUID wsId,
            @PathVariable("userId") UUID userId,
            @Valid @RequestBody UpdateMemberRoleRequest request) {
        return ResponseEntity.ok(ApiSuccessResponse.ok(
                workspaceService.updateMemberRole(wsId, userId, request)));
    }

    @DeleteMapping("/{wsId}/members/{userId}")
    @PreAuthorize("@workspaceSecurity.hasRole(#wsId, authentication, 'ADMIN')")
    public ResponseEntity<Void> removeMember(
            @PathVariable("wsId") UUID wsId,
            @PathVariable("userId") UUID userId) {
        workspaceService.removeMember(wsId, userId);
        return ResponseEntity.noContent().build();
    }
}
