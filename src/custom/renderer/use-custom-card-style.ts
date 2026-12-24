import { selectDrawsWorktreeCardCustom } from '@/store/appearance/worktree-card-style'
import { useAppStoreFields } from '@/store/use-app-store-keys'

/** Whether the sidebar draws the fork's Custom cards. */
export function useCustomCardStyle(): boolean {
  return useAppStoreFields(['settings', 'worktreeCardsIntroChoice'], selectDrawsWorktreeCardCustom)
}
