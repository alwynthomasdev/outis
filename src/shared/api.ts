// The API the preload script exposes to the window as `window.outis`.
import type {
  CellChange,
  Dataset,
  FieldProfile,
  FieldRule,
  JsonChange,
  Library,
  Recipe,
  RunSummary,
  Settings,
  Span,
  TextOptions,
  TextResult
} from '../core/types'

export interface OpenedDataset {
  id: string
  name: string
  path: string
  size: number
  data: Dataset
  fields: FieldProfile[]
}

/** What opening a file on the Files screen gives: a dataset, or an email to open as text. */
export type OpenedDataResult = OpenedDataset | { emailPath: string }

export interface RunResult {
  output: Dataset
  changes: CellChange[] | JsonChange[]
  summary: RunSummary
}

export interface NerStatus {
  modelId: string
  installed: boolean
  loaded: boolean
  error: string | null
}

export interface BlockedRequest {
  time: string
  url: string
  source: string
}

export interface AppInfo {
  version: string
  userData: string
  modelDir: string
  dev: boolean
}

export interface OutisApi {
  pathForFile(file: File): string

  openDataFile(path?: string): Promise<OpenedDataResult | null>
  runRecipe(datasetId: string, rules: FieldRule[]): Promise<RunResult>
  cancelRun(): Promise<void>
  onProgress(cb: (p: { done: number; total: number }) => void): () => void
  exportDataset(datasetId: string, suggestedName: string): Promise<string | null>
  saveRecipe(recipe: Recipe): Promise<string | null>
  loadRecipe(): Promise<Recipe | null>

  /** Emails (.eml, .msg) come back as plain text; `notes` says what was left out. */
  openTextFile(path?: string): Promise<{ name: string; text: string; notes?: string[] } | null>
  saveText(text: string, suggestedName: string): Promise<string | null>
  /** Put text on the system clipboard. */
  copyText(text: string): Promise<void>
  detectText(text: string, options?: Partial<TextOptions>): Promise<Span[]>
  anonymiseText(text: string, spans: Span[], action?: TextOptions['action']): Promise<TextResult>

  getLibrary(): Promise<Library>
  saveLibrary(lib: Library): Promise<Library>
  resetLibrary(): Promise<Library>
  importLibrary(): Promise<Library | null>
  exportLibrary(lib: Library): Promise<string | null>

  getSettings(): Promise<Settings>
  saveSettings(s: Settings): Promise<Settings>

  nerStatus(): Promise<NerStatus>
  warmUpNer(): Promise<NerStatus>
  exportMapping(): Promise<string | null>

  networkLog(): Promise<BlockedRequest[]>
  onNetworkBlocked(cb: (b: BlockedRequest) => void): () => void
  appInfo(): Promise<AppInfo>
}
