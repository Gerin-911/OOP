package com.livingdocs.identity.service;

import com.livingdocs.identity.entity.Workspace;
import com.livingdocs.identity.entity.WorkspaceInvitation;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class LoggingWorkspaceInvitationEmailSender implements WorkspaceInvitationEmailSender {

    private static final Logger log = LoggerFactory.getLogger(LoggingWorkspaceInvitationEmailSender.class);

    @Override
    public void sendInvitation(Workspace workspace, WorkspaceInvitation invitation, String inviterName) {
        log.info(
                "Sending workspace invitation email to={} workspaceId={} workspaceName='{}' role={} invitedBy='{}' expiresAt={}",
                invitation.getEmail(),
                workspace.getId(),
                workspace.getName(),
                invitation.getRole(),
                inviterName,
                invitation.getExpiresAt());
    }
}
