import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/class-names'

type CopyXRayAiPromptButtonProps = {
  buildPrompt: () => string
  className?: string
  disabled?: boolean
}

async function writeTextToClipboard(text: string): Promise<void> {
  if (window.api?.ui?.writeTerminalClipboardText) {
    await window.api.ui.writeTerminalClipboardText(text)
    return
  }
  await navigator.clipboard.writeText(text)
}

export function CopyXRayAiPromptButton({
  buildPrompt,
  className,
  disabled = false
}: CopyXRayAiPromptButtonProps): React.JSX.Element {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [])

  const handleCopy = useCallback(async () => {
    if (disabled) {
      return
    }
    try {
      const prompt = buildPrompt()
      if (!prompt) {
        return
      }
      await writeTextToClipboard(prompt)
      setCopied(true)
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
      timerRef.current = window.setTimeout(() => {
        setCopied(false)
        timerRef.current = null
      }, 2000)
    } catch {
      toast.error('Failed to copy X-Ray prompt to clipboard.')
    }
  }, [buildPrompt, disabled])

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      disabled={disabled}
      title="Copy structured X-Ray diagnostic prompt to paste into an AI chat"
      className={cn(
        'inline-flex items-center gap-1 rounded-[3px] border px-2 py-1 text-[11px] font-medium transition disabled:pointer-events-none disabled:opacity-45',
        copied
          ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
          : 'border-sky-400/35 bg-sky-500/10 text-sky-300 hover:border-sky-400/60 hover:bg-sky-500/20',
        className
      )}
    >
      {copied ? <Check className="size-3" /> : <Sparkles className="size-3" />}
      {copied ? 'Copied!' : 'Copy for AI'}
    </button>
  )
}
