import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { UnitSystem } from '@shared/units'

interface UnitsContextValue {
  units: UnitSystem
  setUnits: (units: UnitSystem) => Promise<void>
}

const UnitsContext = createContext<UnitsContextValue>({
  units: 'us',
  setUnits: async () => {}
})

/** Loads the saved unit system and shares it with every page. US until it has loaded. */
export function UnitsProvider({ children }: { children: ReactNode }) {
  const [units, setState] = useState<UnitSystem>('us')

  useEffect(() => {
    let active = true
    window.api.settings
      .get()
      .then((settings) => active && setState(settings.units))
      .catch(() => {
        // Keep US units if settings can't be read; the app still works.
      })
    return () => {
      active = false
    }
  }, [])

  // The choice shows at once, and goes back if it can't be saved.
  const setUnits = useCallback(
    async (next: UnitSystem) => {
      const previous = units
      setState(next)
      try {
        setState((await window.api.settings.update({ units: next })).units)
      } catch (error) {
        setState(previous)
        throw error
      }
    },
    [units]
  )

  return <UnitsContext.Provider value={{ units, setUnits }}>{children}</UnitsContext.Provider>
}

export const useUnits = (): UnitsContextValue => useContext(UnitsContext)
