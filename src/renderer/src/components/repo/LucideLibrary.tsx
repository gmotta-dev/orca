import React, { useState } from 'react'
import { icons, Folder, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'

const catalog: Readonly<Record<string, LucideIcon>> = icons
const featured =
  'Layers Rocket Orbit Waves Aperture Mountain Cloud Zap Atom Cpu Globe Boxes Sparkles CodeXml Bot SquareTerminal Database GitBranch Flame Compass Palette Gamepad2 Gem Heart Crown Feather Leaf Music Ship Telescope Cat Bird Sun Snowflake Coffee Plane Workflow ShieldCheck Radio Radar Binary Box Folder Smartphone BookOpen Network Puzzle Braces Server Star CircuitBoard Command DraftingCompass Moon'.split(
    ' '
  )
const names = [
  ...new Set([...featured.filter((name) => Object.hasOwn(catalog, name)), ...Object.keys(catalog)])
]
const aliases: Record<string, string> = {
  pasta: 'folder',
  arquivo: 'file',
  codigo: 'code',
  terminal: 'terminal',
  foguete: 'rocket',
  web: 'globe',
  rede: 'network',
  nuvem: 'cloud',
  servidor: 'server',
  dados: 'database',
  banco: 'database',
  robo: 'bot',
  camadas: 'layers',
  caixa: 'box',
  ferramenta: 'wrench',
  engrenagem: 'settings',
  casa: 'house',
  estrela: 'star',
  livro: 'book',
  montanha: 'mountain',
  coracao: 'heart',
  raio: 'zap',
  cores: 'palette',
  celular: 'smartphone',
  jogo: 'gamepad',
  ondas: 'waves',
  planeta: 'orbit',
  sol: 'sun',
  lua: 'moon',
  trabalho: 'briefcase',
  grafico: 'chart',
  musica: 'music',
  imagem: 'image',
  fogo: 'flame',
  escudo: 'shield',
  busca: 'search',
  ramo: 'gitbranch'
}
export function LibraryGlyph({
  name,
  ...props
}: { name: string } & React.SVGProps<SVGSVGElement>): React.JSX.Element {
  const Icon = Object.hasOwn(catalog, name) ? catalog[name] : Folder
  return <Icon {...props} />
}

export function LucideLibrary({
  selected,
  onChoose
}: {
  selected?: string | null
  onChoose: (name: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(80)
  const grid = React.useRef<HTMLDivElement>(null)
  const term = query
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]/g, '')
  const matches = names.filter(
    (name) =>
      name.toLowerCase().includes(term) ||
      (Object.hasOwn(aliases, term) && name.toLowerCase().includes(aliases[term]))
  )
  const search = t('railIcons.search', 'Search Lucide icons')
  return (
    <div className="space-y-2">
      <Input
        type="search"
        value={query}
        aria-label={search}
        placeholder={search}
        density="compact"
        onKeyDown={(e) => {
          if (e.key !== 'Escape') {
            e.stopPropagation()
          }
        }}
        onChange={(e) => {
          setQuery(e.target.value)
          setLimit(80)
          grid.current?.scrollTo(0, 0)
        }}
      />
      <div
        ref={grid}
        className="scrollbar-sleek grid max-h-48 grid-cols-[repeat(auto-fill,minmax(32px,1fr))] gap-1 overflow-y-auto p-1"
        onScroll={(e) => {
          const node = e.currentTarget
          if (
            node.scrollHeight - node.clientHeight - node.scrollTop < 64 &&
            limit < matches.length
          ) {
            setLimit(limit + 80)
          }
        }}
      >
        {matches.slice(0, limit).map((name) => (
          <Tooltip key={name}>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant={selected === name ? 'secondary' : 'ghost'}
                size="icon-xs"
                className="size-8"
                aria-label={name}
                aria-pressed={selected === name}
                onClick={() => onChoose(name)}
              >
                <LibraryGlyph name={name} className="size-[18px]" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {name}
            </TooltipContent>
          </Tooltip>
        ))}
        {!matches.length && (
          <span className="col-span-full p-2 text-xs text-muted-foreground">
            {t('railIcons.empty', 'No icons found')}
          </span>
        )}
      </div>
    </div>
  )
}
