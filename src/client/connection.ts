import type { PlayerProfile } from '../shared/messages'

export function connectionMessage(transportReady: boolean, snapshotAlive: boolean, snapshotSeen: boolean,
  profile: PlayerProfile | undefined, loadStatus: string): string {
  if (!transportReady) return 'Connecting to multiplayer…'
  if (!snapshotAlive) return snapshotSeen ? 'Sea server disconnected. Reconnecting…' : 'Sea server is starting…'
  if (!profile) return loadStatus === 'load_failed' ? 'Progress could not load. Retrying safely…' : 'Loading your progress…'
  return ''
}

export function progressMessage(profile: PlayerProfile): string {
  if (profile.saveStatus === 'preview') return 'Preview · progress resets on restart'
  if (profile.guest) return 'Guest visit · progress lasts this session'
  if (profile.saved) return 'Progress saved'
  if (profile.saveStatus === 'retrying') return 'Checkpoint save pending. Retrying…'
  if (profile.saveStatus === 'saving') return 'Saving checkpoint…'
  return 'Progress saves at checkpoints and departure'
}
