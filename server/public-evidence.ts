import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import { publicationPath, verifyPublication } from './capture.ts'

export function publicEvidence(root: string): Plugin {
  const id = 'virtual:trustai-public-evidence'
  const path = resolve(root, publicationPath)
  return {
    name: 'trustai-public-evidence',
    resolveId(source) { if (source === id) return '\0' + id },
    load(source) {
      if (source !== '\0' + id) return
      let contents: string
      try {
        contents = readFileSync(path, 'utf8')
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 'export default null'
        throw new Error('Could not open the staged public evidence file.')
      }
      this.addWatchFile(path)
      try {
        const exported = JSON.stringify(verifyPublication(JSON.parse(contents)))
        const key = process.env.TRUSTAI_AZURE_KEY
        if (key && exported.includes(key)) throw new Error('Staged publication contains the configured credential.')
        return 'export default ' + exported
      } catch {
        throw new Error('Staged public evidence failed validation. Remove it or correct and reapprove it before building.')
      }
    },
  }
}
