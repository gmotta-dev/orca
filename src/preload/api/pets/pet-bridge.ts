import { ipcRenderer } from 'electron'
import type { CustomPet } from '../../../shared/pets/pet-types'
import type { PetImportFailure } from '../../../shared/pets/pet-import-failure-copy'
import type {
  ContextXRaySnapshot,
  ContextXRayTurnRequest,
  ContextXRayTurnSnapshot
} from '../../../shared/pets/orca-tamagotchi-types'
import type { PreloadApi } from '../../api-types'

export const petApi = {
  import: (): Promise<CustomPet | PetImportFailure | null> => ipcRenderer.invoke('pet:import'),
  importPetBundle: (): Promise<CustomPet | PetImportFailure | null> =>
    ipcRenderer.invoke('pet:importPetBundle'),
  read: (id: string, fileName: string, kind?: 'image' | 'bundle'): Promise<ArrayBuffer | null> =>
    ipcRenderer.invoke('pet:read', id, fileName, kind),
  delete: (id: string, fileName: string, kind?: 'image' | 'bundle'): Promise<void> =>
    ipcRenderer.invoke('pet:delete', id, fileName, kind),
  getContextXRay: (): Promise<ContextXRaySnapshot> => ipcRenderer.invoke('pet:getContextXRay'),
  getTurnXRay: (request: ContextXRayTurnRequest): Promise<ContextXRayTurnSnapshot | null> =>
    ipcRenderer.invoke('pet:getTurnXRay', request)
} satisfies PreloadApi['pet']
