import type { CustomPet } from '../../../shared/pets/pet-types'
import type { PetWindowAction, PetWindowPresentation } from '../../../shared/pets/pet-window-types'
import type { PetImportFailure } from '../../../shared/pets/pet-import-failure-copy'
import type {
  ContextXRaySnapshot,
  ContextXRayTurnRequest,
  ContextXRayTurnSnapshot
} from '../../../shared/pets/orca-tamagotchi-types'

export type PetApi = {
  import: () => Promise<CustomPet | PetImportFailure | null>
  importPetBundle: () => Promise<CustomPet | PetImportFailure | null>
  read: (id: string, fileName: string, kind?: 'image' | 'bundle') => Promise<ArrayBuffer | null>
  delete: (id: string, fileName: string, kind?: 'image' | 'bundle') => Promise<void>
  getContextXRay: () => Promise<ContextXRaySnapshot>
  getTurnXRay: (request: ContextXRayTurnRequest) => Promise<ContextXRayTurnSnapshot | null>
}

export type PetWindowApi = {
  isSupported: () => Promise<boolean>
  /** Shows or updates the pet's own window; null takes this Orca window's claim on it back. */
  present: (presentation: PetWindowPresentation | null) => Promise<void>
  onAction: (listener: (action: PetWindowAction) => void) => () => void
}
