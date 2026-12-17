export type MutationResult = { error: string; saved: boolean };
export type PreparationComment = { id: string; topic: string; author: string; canEdit: boolean; body: string; createdAt: string };
export type PreparationSnapshot = {
  canEditShared: boolean;
  shared: Record<string, boolean>;
  comments: PreparationComment[];
};
