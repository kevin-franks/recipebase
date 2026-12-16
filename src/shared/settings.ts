import { z } from 'zod'
import { UnitSystemSchema } from './units'

export const SettingsUpdateSchema = z.object({ units: UnitSystemSchema }).partial()

export interface AppSettings {
  /** How amounts are shown on recipe pages and shopping lists. US is the default. */
  units: z.infer<typeof UnitSystemSchema>
}

export type SettingsUpdate = z.input<typeof SettingsUpdateSchema>

export const DEFAULT_SETTINGS: AppSettings = { units: 'us' }
