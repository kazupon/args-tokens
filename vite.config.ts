import { configDefaults, defineConfig } from 'vite-plus'
import {
  defaultIgnoreFilesOfEnforceHeaderCommentRule,
  defineFmtConfig,
  defineLintConfig
} from '@kazupon/vp-config'

const packOptions = {
  outDir: 'lib',
  clean: true,
  // `isolatedDeclarations` would switch the generator to oxc, which drops the JSDoc of the modules
  dts: { generator: 'tsgo' as const },
  fixedExtension: false,
  // the declaration files keep the JSDoc, which editors show
  outputOptions: { comments: { jsdoc: false } }
}

const config: ReturnType<typeof defineConfig> = defineConfig({
  staged: {
    '*': 'vp check --fix'
  },
  // the main entry reads two files, itself and the one that it shares with the resolver and the
  // combinators. The parser and the utilities are built apart, with a copy of their functions in the
  // shared file: they have no class and no state, so the copies do not differ
  pack: [
    { ...packOptions, entry: ['src/index.ts', 'src/resolver.ts', 'src/combinators.ts'] },
    { ...packOptions, entry: ['src/parser.ts', 'src/utils.ts'] }
  ],
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'default',
          // bench/vitest.bench.js measures the built lib/: let Node load it, since the module runner
          // would make each call between its files go through a getter, which the benchmarks measure
          server: { deps: { external: [/\/lib\/[^/]+\.js$/] } },
          typecheck: {
            enabled: true,
            exclude: [...configDefaults.typecheck.exclude, 'src/**/*.inexact.test-d.ts']
          }
        }
      },
      {
        // type-check the sources and all the type tests without exactOptionalPropertyTypes too,
        // which tsconfig.json turns on. A type test that can only be written without it goes into a
        // *.inexact.test-d.ts file, which tsconfig.json and the default project leave out; vp check
        // and the editor type-check such a file with the default options, without @types/node
        extends: true,
        test: {
          name: 'inexact',
          include: [],
          benchmark: { include: [] },
          typecheck: {
            enabled: true,
            only: true,
            include: ['src/**/*.test-d.ts'],
            tsconfig: './tsconfig.inexact.json'
          }
        }
      }
    ]
  },
  lint: defineLintConfig({
    ignorePatterns: [
      '.plans/**',
      '.notes/**',
      '.vscode',
      'lib',
      'docs',
      'tsconfig.json',
      'CHANGELOG.md',
      'playground/bun/**'
    ],
    comments: {
      noTagComments: {
        tags: ['TODO', 'FIXME', 'BUG']
      },
      enForceHeaderComment: {
        ignoreFiles: [...defaultIgnoreFilesOfEnforceHeaderCommentRule, 'bench/**']
      }
    },
    jsdoc: { typescript: 'syntax' },
    regexp: {},
    overrides: [
      {
        // the JSDoc of the suites object in bench/suites.js describes the register and check
        // methods of each suite
        files: ['bench/**/*.{js,mjs,cjs,ts}'],
        rules: { '@kazupon/enforce-header-comment': 'off', 'ox-jsdoc/require-jsdoc': 'off' }
      }
    ]
  }),
  fmt: defineFmtConfig({
    printWidth: 100,
    ignorePatterns: ['CHANGELOG.md', 'playground/**'],
    overrides: [
      {
        // the API references keep the line breaks of the JSDoc prose, which 'never' would join
        files: ['docs/**/*.md'],
        options: { proseWrap: 'preserve' }
      }
    ]
  })
})

export default config
