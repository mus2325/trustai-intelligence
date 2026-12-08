import { createRoot } from 'react-dom/client'
import { FluentProvider, webLightTheme } from '@fluentui/react-components'
import { HashRouter } from 'react-router-dom'
import { App } from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <FluentProvider theme={{ ...webLightTheme, colorBrandBackground: '#11695e', colorBrandBackgroundHover: '#0c584e', colorBrandBackgroundPressed: '#09483f', colorBrandForeground1: '#11695e', fontFamilyBase: '"Segoe UI", system-ui, sans-serif' }}>
    <HashRouter><App /></HashRouter>
  </FluentProvider>,
)
