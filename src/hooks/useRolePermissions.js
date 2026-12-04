import { useMemo } from 'react';

export function useRolePermissions(role, teamStatus = 'ongoing') {
  return useMemo(() => {
    const isCompleted = teamStatus === 'completed';
    const isOwner = role === 'owner';
    const isEditor = role === 'editor';
    const isViewer = role === 'viewer';
    const canWrite = !isCompleted && (isOwner || isEditor);

    return {
      role,
      isCompleted,
      isOwner,
      isEditor,
      isViewer,
      canUpload: canWrite,
      canEditMedia: canWrite,
      canDeleteMedia: canWrite,
      canManageAlbums: canWrite,
      canCreateShareLinks: canWrite,
      canManageMembers: !isCompleted && isOwner,
      canToggleTeamStatus: isOwner,
      canViewLogs: Boolean(role),
    };
  }, [role, teamStatus]);
}
