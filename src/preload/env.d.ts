import type { MainApi, SyncApi } from '@shared/api'

declare global {
  interface Window {
    api: MainApi
    syncApi: SyncApi
  }
}
export {}
