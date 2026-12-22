import { app, ipcMain } from 'electron'
import type {
  TsNavCloseFileParams,
  TsNavCompletionDetailParams,
  TsNavDiagnosticsParams,
  TsNavPositionParams,
  TsNavSyncFileParams,
  TsProjectCheckParams
} from '../shared/ts-navigation-types'
import { TsNavigationManager } from './ts-navigation-manager'
import {
  cancelLocalEslintForFile,
  disposeLocalEslintDiagnostics,
  runLocalEslintDiagnostics
} from './eslint-local-diagnostics'
import { runTsProjectCheck } from './ts-project-check'

let manager: TsNavigationManager | null = null

function getManager(): TsNavigationManager {
  if (!manager) {
    manager = new TsNavigationManager()
  }
  return manager
}

export function registerEditorTsNavigationHandlers(): void {
  ipcMain.handle('tsNav:syncFile', (_event, params: TsNavSyncFileParams) => {
    getManager().syncFile(params)
  })

  ipcMain.handle('tsNav:closeFile', (_event, params: TsNavCloseFileParams) => {
    getManager().closeFile(params)
    cancelLocalEslintForFile(params.filePath)
  })

  ipcMain.handle('tsNav:definition', (_event, params: TsNavPositionParams) =>
    getManager().getDefinition(params)
  )

  ipcMain.handle('tsNav:references', (_event, params: TsNavPositionParams) =>
    getManager().getReferences(params)
  )

  ipcMain.handle('tsNav:hover', (_event, params: TsNavPositionParams) =>
    getManager().getHover(params)
  )

  ipcMain.handle('tsNav:completions', (_event, params: TsNavPositionParams) =>
    getManager().getCompletions(params)
  )

  ipcMain.handle('tsNav:completionDetail', (_event, params: TsNavCompletionDetailParams) =>
    getManager().getCompletionDetail(params)
  )

  ipcMain.handle('tsNav:diagnostics', (_event, params: TsNavDiagnosticsParams) =>
    getManager().getDiagnostics(params)
  )

  ipcMain.handle('tsNav:eslintDiagnostics', (_event, params: TsNavDiagnosticsParams) =>
    runLocalEslintDiagnostics(params)
  )

  ipcMain.handle('tsNav:projectCheck', (_event, params: TsProjectCheckParams) =>
    runTsProjectCheck(params)
  )

  app.once('will-quit', () => {
    manager?.disposeAll()
    manager = null
    disposeLocalEslintDiagnostics()
  })
}
