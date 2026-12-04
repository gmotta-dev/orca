import { ipcRenderer } from 'electron'
import type {
  TsNavCloseFileParams,
  TsNavCompletionDetailParams,
  TsNavCompletionDetailResult,
  TsNavCompletionsResult,
  TsNavDefinitionResult,
  TsNavDiagnosticsParams,
  TsNavDiagnosticsResult,
  TsNavHoverResult,
  TsNavPositionParams,
  TsNavReferencesResult,
  TsNavSyncFileParams,
  TsProjectCheckParams,
  TsProjectCheckResult
} from '../shared/ts-navigation-types'

export type TsNavigationApi = {
  syncFile: (params: TsNavSyncFileParams) => Promise<void>
  closeFile: (params: TsNavCloseFileParams) => Promise<void>
  definition: (params: TsNavPositionParams) => Promise<TsNavDefinitionResult>
  references: (params: TsNavPositionParams) => Promise<TsNavReferencesResult>
  hover: (params: TsNavPositionParams) => Promise<TsNavHoverResult>
  completions: (params: TsNavPositionParams) => Promise<TsNavCompletionsResult>
  completionDetail: (params: TsNavCompletionDetailParams) => Promise<TsNavCompletionDetailResult>
  diagnostics: (params: TsNavDiagnosticsParams) => Promise<TsNavDiagnosticsResult>
  eslintDiagnostics: (params: TsNavDiagnosticsParams) => Promise<TsNavDiagnosticsResult>
  projectCheck: (params: TsProjectCheckParams) => Promise<TsProjectCheckResult>
}

export const tsNavigationApi: TsNavigationApi = {
  syncFile: (params) => ipcRenderer.invoke('tsNav:syncFile', params),
  closeFile: (params) => ipcRenderer.invoke('tsNav:closeFile', params),
  definition: (params) => ipcRenderer.invoke('tsNav:definition', params),
  references: (params) => ipcRenderer.invoke('tsNav:references', params),
  hover: (params) => ipcRenderer.invoke('tsNav:hover', params),
  completions: (params) => ipcRenderer.invoke('tsNav:completions', params),
  completionDetail: (params) => ipcRenderer.invoke('tsNav:completionDetail', params),
  diagnostics: (params) => ipcRenderer.invoke('tsNav:diagnostics', params),
  eslintDiagnostics: (params) => ipcRenderer.invoke('tsNav:eslintDiagnostics', params),
  projectCheck: (params) => ipcRenderer.invoke('tsNav:projectCheck', params)
}
