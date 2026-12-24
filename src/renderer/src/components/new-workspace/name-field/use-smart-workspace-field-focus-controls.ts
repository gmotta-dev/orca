import { useCallback, useEffect, useRef, useState } from 'react'
import { useOpeningFocusRing } from '@/lib/keyboard/use-opening-focus-ring'
import type { SmartWorkspaceNameFieldProps } from './smart-workspace-name-field-model'
import type { SmartNameMode } from '../../../../../shared/new-workspace/smart-workspace-source-results'

type FieldState = { mode: SmartNameMode; crossRepoPrompt?: unknown }

export function useSmartWorkspaceFieldFocusControls({
  props,
  state
}: {
  props: Pick<SmartWorkspaceNameFieldProps, 'selectedSource' | 'inputRef' | 'onValueChange'> & {
    disabled: boolean
  }
  state: FieldState
}) {
  const { disabled, selectedSource, inputRef, onValueChange } = props
  const { mode, crossRepoPrompt } = state
  const [open, setOpen] = useState(false)
  // The composer dialog opens focused on the name input, unless a source pill replaces it or a
  // disconnected project leaves it disabled (focus() on a disabled input does nothing).
  const nameInputFocusRing = useOpeningFocusRing(selectedSource === null && !disabled)
  const [emojiCommandValue, setEmojiCommandValue] = useState('')
  const [emojiCursor, setEmojiCursor] = useState<number | null>(null)
  const localInputRef = useRef<HTMLInputElement | null>(null)
  const selectedSourcePillRef = useRef<HTMLDivElement | null>(null)
  const pendingPillFocusRef = useRef(false)
  const suppressOpenOnPillFocusRef = useRef(false)
  const pendingInputFocusRef = useRef(false)
  const focusToKeepOnAutoSelectRef = useRef<Element | null>(null)
  const tabsListRef = useRef<HTMLDivElement | null>(null)
  const localInputFocusFrameRef = useRef<number | null>(null)
  const deferSourcePopoverUntilInteractionRef = useRef(true)
  useEffect(() => {
    if (disabled || mode === 'text' || crossRepoPrompt) {
      setOpen(false)
    }
  }, [disabled, mode, crossRepoPrompt])
  const requestPillFocusAfterClose = useCallback((): void => {
    pendingPillFocusRef.current = true
    suppressOpenOnPillFocusRef.current = true
  }, [])
  const consumeSuppressOpenOnPillFocus = useCallback((): boolean => {
    if (!suppressOpenOnPillFocusRef.current) {
      return false
    }
    suppressOpenOnPillFocusRef.current = false
    return true
  }, [])
  const requestInputFocusOnMount = useCallback((): void => {
    pendingInputFocusRef.current = true
  }, [])
  const setSelectedSourceNode = useCallback((node: HTMLDivElement | null) => {
    selectedSourcePillRef.current = node
    if (!node || !pendingPillFocusRef.current) {
      return
    }
    pendingPillFocusRef.current = false
    const focusToKeep = focusToKeepOnAutoSelectRef.current
    focusToKeepOnAutoSelectRef.current = null
    // Why: a background auto-select must not pull focus from a control the user moved to.
    if (focusToKeep !== null && focusToKeep === document.activeElement) {
      suppressOpenOnPillFocusRef.current = false
      return
    }
    // Why: input unmounts after row acceptance or Escape; focus the pill without stealing initial modal focus.
    node.focus({ preventScroll: true })
  }, [])
  const cancelLocalInputFocusFrame = useCallback((): void => {
    if (localInputFocusFrameRef.current === null) {
      return
    }
    cancelAnimationFrame(localInputFocusFrameRef.current)
    localInputFocusFrameRef.current = null
  }, [localInputFocusFrameRef])
  const openSourcePopover = useCallback(
    (nextMode = mode): void => {
      if (!disabled && nextMode !== 'text') {
        deferSourcePopoverUntilInteractionRef.current = false
        setOpen(true)
      }
    },
    [disabled, mode]
  )
  const openSelectedSourceSearch = useCallback((): void => {
    if (disabled || mode === 'text') {
      return
    }
    pendingInputFocusRef.current = true
    openSourcePopover()
  }, [disabled, mode, openSourcePopover])
  const closeSelectedSourceSearchToPill = useCallback((): void => {
    if (selectedSource && mode !== 'text') {
      onValueChange('')
    }
    requestPillFocusAfterClose()
    setOpen(false)
  }, [mode, onValueChange, requestPillFocusAfterClose, selectedSource])
  const handleSourcePopoverOpenChange = useCallback(
    (next: boolean): void => {
      if (disabled) {
        setOpen(false)
        return
      }
      if (next && deferSourcePopoverUntilInteractionRef.current) {
        return
      }
      if (!next && selectedSource && mode !== 'text') {
        onValueChange('')
      }
      setOpen(next)
    },
    [deferSourcePopoverUntilInteractionRef, disabled, mode, onValueChange, selectedSource, setOpen]
  )
  // Stable so the memoized emoji picker button skips re-rendering on every keystroke.
  const handleEmojiPickerOpenChange = useCallback((pickerOpen: boolean): void => {
    if (pickerOpen) {
      // Why: the source results list and `:` suggestions would otherwise sit under the picker.
      setOpen(false)
      setEmojiCursor(null)
    }
  }, [])
  const setInputNode = useCallback(
    (node: HTMLInputElement | null) => {
      if (node === null) {
        cancelLocalInputFocusFrame()
      }
      localInputRef.current = node
      if (inputRef) {
        inputRef.current = node
      }
      if (node && pendingInputFocusRef.current) {
        pendingInputFocusRef.current = false
        node.focus({ preventScroll: true })
      }
    },
    [cancelLocalInputFocusFrame, inputRef, localInputRef]
  )

  return {
    open,
    setOpen,
    nameInputFocusRing,
    emojiCommandValue,
    setEmojiCommandValue,
    emojiCursor,
    setEmojiCursor,
    localInputRef,
    selectedSourcePillRef,
    tabsListRef,
    localInputFocusFrameRef,
    focusToKeepOnAutoSelectRef,
    setSelectedSourceNode,
    requestPillFocusAfterClose,
    consumeSuppressOpenOnPillFocus,
    requestInputFocusOnMount,
    openSelectedSourceSearch,
    closeSelectedSourceSearchToPill,
    cancelLocalInputFocusFrame,
    openSourcePopover,
    handleSourcePopoverOpenChange,
    handleEmojiPickerOpenChange,
    setInputNode
  }
}
