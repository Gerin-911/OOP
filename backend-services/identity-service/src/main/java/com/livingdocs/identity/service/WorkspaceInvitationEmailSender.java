package com.livingdocs.identity.service;

import com.livingdocs.identity.entity.Workspace;
import com.livingdocs.identity.entity.WorkspaceInvitation;

public interface WorkspaceInvitationEmailSender {
    void sendInvitation(Workspace workspace, WorkspaceInvitation invitation, String inviterName);
}
