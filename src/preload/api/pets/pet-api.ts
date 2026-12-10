import type { CustomPet } from '../../../shared/pets/pet-types'
import type { PetImportFailure } from '../../../shared/pets/pet-import-failure-copy'
import type { ContextXRaySnapshot } from '../../../shared/pets/orca-tamagotchi-types'

export type PetApi = {
  import: () => Promise<CustomPet | PetImportFailure | null>
  importPetBundle: () => Promise<CustomPet | PetImportFailure | null>
  read: (id: string, fileName: string, kind?: 'image' | 'bundle') => Promise<ArrayBuffer | null>
  delete: (id: string, fileName: string, kind?: 'image' | 'bundle') => Promise<void>
  getContextXRay: () => Promise<ContextXRaySnapshot>
}
