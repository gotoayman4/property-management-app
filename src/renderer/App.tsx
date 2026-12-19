import { CacheProvider, Global } from '@emotion/react'
import { ThemeProvider, CssBaseline } from '@mui/material'
import React, { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { RouterProvider } from 'react-router-dom'
import AuthGate from './components/AuthGate'
import { AuthProvider } from './contexts/AuthContext'
import { router } from './router'
import { useUiPreferences } from './stores/uiPreferencesStore'
import { getTheme } from './theme/theme'
import { cacheLtr, cacheRtl } from './utils/emotionCache'
import './i18n'

export default function App(): React.JSX.Element {
  const { i18n } = useTranslation()
  const themeMode = useUiPreferences((s) => s.theme)
  const fontSize = useUiPreferences((s) => s.fontSize)
  const refreshPrefs = useUiPreferences((s) => s.refresh)

  const direction = i18n.language === 'ar' ? 'rtl' : 'ltr'

  // Bootstrap: pull persisted theme/font_size/language from DB via Zustand on mount.
  // The store stays reactive — Settings.tsx calls refresh() after any save, and the
  // subscribed selectors re-render App.tsx with the new values immediately.
  useEffect(() => {
    refreshPrefs()
  }, [refreshPrefs])

  // Reconcile the persisted DB language preference on launch.
  useEffect(() => {
    async function reconcileLanguage(): Promise<void> {
      try {
        const settings = (await window.api.settings.get()) as { app_language?: string }
        if (settings?.app_language && settings.app_language !== i18n.language) {
          await i18n.changeLanguage(settings.app_language)
        }
      } catch (err) {
        console.error('Failed to load initial settings from database:', err)
      }
    }
    reconcileLanguage()
  }, [i18n])

  // Update layout direction whenever language changes
  useEffect(() => {
    const currentLang = i18n.language || 'ar'
    const nextDir = currentLang === 'ar' ? 'rtl' : 'ltr'
    document.documentElement.dir = nextDir
    document.documentElement.lang = currentLang
  }, [i18n.language])

  const theme = useMemo(
    () => getTheme(direction, themeMode, fontSize),
    [direction, themeMode, fontSize]
  )
  const cache = direction === 'rtl' ? cacheRtl : cacheLtr

  return (
    <CacheProvider value={cache} key={direction}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Global
          // @ts-expect-error Emotion CSS type too narrow for `direction: ltr !important` needed to override RTL plugin
          styles={{
            'input[type="email"], input[type="password"], input[type="tel"], input[type="number"], input[inputmode="decimal"], input[inputmode="numeric"], input[inputmode="tel"], input[inputmode="email"]':
              {
                direction: 'ltr !important',
                textAlign: 'start'
              }
          }}
        />
        <AuthProvider>
          <AuthGate>
            <RouterProvider router={router} />
          </AuthGate>
        </AuthProvider>
      </ThemeProvider>
    </CacheProvider>
  )
}
