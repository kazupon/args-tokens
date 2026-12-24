import { defineConfig } from 'bumpp'
import { updateChangelog } from 'gh-changelogen'

const config: ReturnType<typeof defineConfig> = defineConfig({
  files: ['package.json'],
  all: true,
  commit: 'release: v%s',
  tag: true,
  push: true,
  execute: async operation => {
    await updateChangelog({
      repository: 'kazupon/args-tokens',
      tagName: `v${operation.state.newVersion}`,
      source: 'generated-notes',
      targetCommitish: 'HEAD',
      output: 'CHANGELOG.md'
    })
  }
})

export default config
