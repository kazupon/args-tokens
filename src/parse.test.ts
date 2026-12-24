import { describe, expect, test } from 'vite-plus/test'
import { parse } from './parse.ts'
import { parseArgs } from './parser.ts'
import { ArgsValidationErrorKeys, resolveArgs } from './resolver.ts'

import type { Args, ArgsValidationError } from './resolver.ts'

const args = {
  help: {
    type: 'boolean',
    short: 'h'
  },
  version: {
    type: 'boolean',
    short: 'v'
  },
  port: {
    type: 'number',
    short: 'p',
    default: 8080
  },
  mode: {
    type: 'string',
    short: 'm'
  },
  silent: {
    type: 'boolean',
    negatable: true
  },
  host: {
    type: 'string',
    short: 'o',
    required: true
  }
} as const satisfies Args

test('parse', () => {
  const argv = [
    'dev',
    '-p9131',
    '--host',
    'example.com',
    'foo',
    '-m=production',
    '--no-silent',
    '-h',
    '--version',
    'bar',
    'baz',
    '--',
    '--help',
    '--version',
    '--port',
    '8080'
  ]
  const { values, positionals, rest, tokens } = parse(argv, { args })
  expect(values).toEqual({
    port: 9131,
    host: 'example.com',
    mode: 'production',
    help: true,
    silent: false,
    version: true
  })
  expect(positionals).toEqual(['dev', 'foo', 'bar', 'baz'])
  expect(rest).toEqual(['--help', '--version', '--port', '8080'])
  expect(tokens).toEqual(parseArgs(argv))
})

test('boolean option with an explicit value', () => {
  expect(parse(['--help=false']).values.help).toBe(false)

  const { values, error } = parse(['--help=x'])
  expect((error!.errors[0] as ArgsValidationError).code).toBe(ArgsValidationErrorKeys.invalidType)
  expect(values.help).toBeUndefined()
})

test('number option without a value', () => {
  const { values, error } = parse(['--port'], { args: { port: { type: 'number' } } })
  expect((error!.errors[0] as ArgsValidationError).code).toBe(ArgsValidationErrorKeys.missingValue)
  expect(values.port).toBeUndefined()
})

test('short option with its value in the same argument, followed by a positional argument', () => {
  const { values, positionals, error } = parse(['-p5', 'file.txt'], {
    args: { port: { type: 'number', short: 'p' } }
  })
  expect(error).toBeUndefined()
  expect(values.port).toBe(5)
  expect(positionals).toEqual(['file.txt'])
})

test('string option with a default and an explicit empty value', () => {
  const { values, error } = parse(['--name='], {
    args: { name: { type: 'string', default: 'def' } }
  })
  expect(error).toBeUndefined()
  expect(values.name).toBe('')
})

test('long option with = written after the same short option with an attached value', () => {
  const { values, error } = parse(['-sv', '--str=x'], {
    args: { str: { type: 'string', short: 's' } }
  })
  expect(error).toBeUndefined()
  expect(values.str).toBe('x')
})

test('an empty argument after -- goes to rest', () => {
  const { positionals, rest, error } = parse(['x', '--', '', 'y'])
  expect(error).toBeUndefined()
  expect(positionals).toEqual(['x'])
  expect(rest).toEqual(['', 'y'])
})

test('shortGrouping is passed to resolveArgs', () => {
  const { values, positionals, error } = parse(['-vp', '5'], {
    args: {
      verbose: { type: 'boolean', short: 'v' },
      port: { type: 'number', short: 'p' }
    },
    shortGrouping: true
  })
  expect(error).toBeUndefined()
  expect(values).toEqual({ verbose: true, port: 5 })
  expect(positionals).toEqual([])
})

test('skipPositional is passed to resolveArgs', () => {
  const schema = { file: { type: 'positional' } } as const satisfies Args
  const { values, positionals, error } = parse(['build', 'main.ts'], {
    args: schema,
    skipPositional: 0
  })
  expect(error).toBeUndefined()
  expect(values.file).toBe('main.ts')
  expect(positionals).toEqual(['build', 'main.ts'])
  // without skipPositional, the first positional argument is not skipped
  expect(parse(['build', 'main.ts'], { args: schema }).values.file).toBe('build')
})

test('toKebab is passed to resolveArgs', () => {
  const schema = { dryRun: { type: 'boolean' } } as const satisfies Args
  const { values, error } = parse(['--dry-run'], { args: schema, toKebab: true })
  expect(error).toBeUndefined()
  expect(values.dryRun).toBe(true)
  // without toKebab, only the name as it is written in the schema matches
  expect(parse(['--dry-run'], { args: schema }).values.dryRun).toBeUndefined()
  expect(parse(['--dryRun'], { args: schema }).values.dryRun).toBe(true)
})

test('the options are passed to resolveArgs without args too', () => {
  // without args, parse() reads the default `help` (`-h`) and `version` (`-v`) options
  const { values, error } = parse(['-hv'], { shortGrouping: true })
  expect(error).toBeUndefined()
  expect(values).toEqual({ help: true, version: true })
})

test('allowCompatible is passed to parseArgs, and the other options to resolveArgs', () => {
  const argv = ['sub', '-dv', '--log-level=2', 'a.txt', '-o-', 'x']
  const { values, positionals, rest, tokens, error } = parse(argv, {
    args: {
      debug: { type: 'boolean', short: 'd' },
      verbose: { type: 'boolean', short: 'v' },
      logLevel: { type: 'number' },
      output: { type: 'string', short: 'o' },
      file: { type: 'positional' }
    },
    allowCompatible: true,
    shortGrouping: true,
    skipPositional: 0,
    toKebab: true
  })
  // with allowCompatible, the `-` of `-o-` is the option terminator, as with `node:util`
  expect(tokens).toEqual(parseArgs(argv, { allowCompatible: true }))
  expect(values).toEqual({ debug: true, verbose: true, logLevel: 2, file: 'a.txt' })
  expect(positionals).toEqual(['sub', 'a.txt'])
  expect(rest).toEqual(['x'])
  expect(error?.errors.map(e => (e as ArgsValidationError).code)).toEqual([
    ArgsValidationErrorKeys.missingValue
  ])
})

test('a custom argument without parse throws, whether or not it is given', () => {
  const args = { config: { type: 'custom' } } satisfies Args

  expect(() => parse([], { args })).toThrow("argument 'config' should have a 'parse' function")
  expect(() => parse(['--config={}'], { args })).toThrow(
    "argument 'config' should have a 'parse' function"
  )
})

test('an enum argument without choices throws, whether or not it is given', () => {
  const args = { level: { type: 'enum' } } satisfies Args

  expect(() => parse([], { args })).toThrow("argument 'level' should have a 'choices' array")
  expect(() => parse(['--level=debug'], { args })).toThrow(
    "argument 'level' should have a 'choices' array"
  )
})

test('reads the schema before the arguments', () => {
  // an iterator that gives the arguments may change the options
  const options: { args: Args } = { args: { help: { type: 'boolean' } } }
  const argv = ['--help']
  Object.defineProperty(argv, Symbol.iterator, {
    value: function* () {
      options.args = {}
      yield '--help'
    }
  })
  const { values, error } = parse(argv, options)
  expect(error).toBeUndefined()
  expect(values).toEqual({ help: true })
})

describe('allowNegativeNumbers', () => {
  const args = {
    command: { type: 'positional' },
    port: { type: 'number', short: 'p' },
    verbose: { type: 'boolean', short: 'V' },
    offsets: { type: 'positional', multiple: true }
  } as const satisfies Args

  test('gives a negative number to a positional argument', () => {
    const argv = ['move', '-15', '--verbose', '-.5', '-23.56,-46.65']
    const { values, positionals, error, tokens } = parse(argv, { args, allowNegativeNumbers: true })
    expect(error).toBeUndefined()
    expect(values).toEqual({
      command: 'move',
      verbose: true,
      offsets: ['-15', '-.5', '-23.56,-46.65']
    })
    expect(positionals).toEqual(['move', '-15', '-.5', '-23.56,-46.65'])
    expect(tokens).toEqual(parseArgs(argv, { allowNegativeNumbers: true }))
  })

  test.each([[['--port', '-5']], [['-p', '-5']], [['--port=-5']], [['-p-5']]])(
    '%o gives the option the value -5',
    given => {
      const { values, error } = parse(['move', ...given], { args, allowNegativeNumbers: true })
      expect(error).toBeUndefined()
      expect(values).toEqual({ command: 'move', port: -5 })
    }
  )

  test('a digit is a positional argument, even when it is a short option in the schema', () => {
    const digit = { one: { type: 'boolean', short: '1' }, rest: { type: 'positional' } } as const
    expect(parse(['-1', 'x'], { args: digit }).values).toEqual({ one: true, rest: 'x' })
    expect(parse(['-1'], { args: digit, allowNegativeNumbers: true }).values).toEqual({
      rest: '-1'
    })
  })

  test('works with passthrough', () => {
    const { values, passthrough } = parse(['-1', '-2', '--watch', '-3'], {
      args: { offset: { type: 'positional' } },
      allowNegativeNumbers: true,
      passthrough: true
    })
    expect(values).toEqual({ offset: '-1' })
    // an option that is not in the schema takes the argument after it
    expect(passthrough).toEqual(['-2', '--watch', '-3'])
  })
})

describe('positionalsFromRest', () => {
  test('gives the arguments after -- to the positional arguments', () => {
    const { values, positionals, rest, error } = parse(['a', 'b', '--', '-c'], {
      args: {
        from: { type: 'positional', multiple: true },
        to: { type: 'positional' }
      },
      positionalsFromRest: true
    })
    expect(error).toBeUndefined()
    expect(values).toEqual({ from: ['a', 'b'], to: '-c' })
    expect(positionals).toEqual(['a', 'b', '-c'])
    expect(rest).toEqual([])
  })

  test('works with passthrough', () => {
    const { values, rest, passthrough } = parse(['--watch', '--', 'vitest', '--run'], {
      args: { command: { type: 'positional' } },
      passthrough: true,
      positionalsFromRest: true
    })
    expect(values).toEqual({ command: 'vitest' })
    expect(rest).toEqual(['--run'])
    expect(passthrough).toEqual(['--watch', '--run'])
  })
})

describe('passthrough', () => {
  const args = {
    script: { type: 'positional' },
    env: { type: 'string', short: 'e' },
    quiet: { type: 'boolean', short: 'q' }
  } as const satisfies Args

  test('gives the arguments that the schema does not take, as they were given', () => {
    const argv = ['exec', 'run.js', '-e', 'prod', '--watch', 'src', '-qk', '--', '--env', 'x']
    const options = { args, shortGrouping: true, skipPositional: 0, passthrough: true }
    const { values, rest, passthrough, passthroughIndices } = parse(argv, options)
    expect(values).toEqual({ script: 'run.js', env: 'prod', quiet: true })
    expect(rest).toEqual(['--env', 'x'])
    expect(passthrough).toEqual(['--watch', 'src', '-qk', '--env', 'x'])
    // the same indexes as `resolveArgs()`
    expect(passthroughIndices).toEqual([4, 5, 6, 8, 9])
    expect(passthroughIndices).toEqual(
      resolveArgs(args, parseArgs(argv), options).passthroughIndices
    )
  })

  test('keeps an inline value, a group and an empty argument as they were given', () => {
    const { passthrough } = parse(['run.js', '--bail=3', '-qk', '', '-e=stage'], {
      args,
      shortGrouping: true,
      passthrough: true
    })
    expect(passthrough).toEqual(['--bail=3', '-qk', ''])
  })

  test('gives no passthrough and passthroughIndices without passthrough, also without args', () => {
    for (const result of [
      parse(['run.js', '--watch', 'src'], { args }),
      parse(['run.js', '--watch', 'src'], { args, passthrough: false }),
      parse(['--watch'])
    ]) {
      expect(Object.keys(result)).toEqual([
        'values',
        'positionals',
        'rest',
        'error',
        'explicit',
        'tokens'
      ])
    }
  })

  test('works with allowCompatible', () => {
    // with allowCompatible, `-e=stage` is `-e` with `=stage`, as in `node:util` `parseArgs`
    const { values, passthrough, error } = parse(['run.js', '-e=stage', '--watch=1', '-q', 'x'], {
      args,
      allowCompatible: true,
      passthrough: true
    })
    expect(error).toBeUndefined()
    expect(values).toEqual({ script: 'run.js', env: '=stage', quiet: true })
    expect(passthrough).toEqual(['--watch=1', 'x'])
  })

  test('leaves out the indexes past the last argument, with allowCompatible', () => {
    // as node:util does, `-p-5` is split into `-p`, `--` and `-5`, and the tokens after the group
    // have indexes past the arguments that they come from
    const argv = ['-p-5', 'input']
    const tokens = parseArgs(argv, { allowCompatible: true })
    expect(tokens.map(token => token.index)).toEqual([0, 0, 1, 2])
    expect(resolveArgs({}, tokens, { passthrough: true }).passthroughIndices).toEqual([0, 1, 2])
    const all = parse(argv, { args: {}, allowCompatible: true, passthrough: true })
    expect(all.passthroughIndices).toEqual([0, 1])
    expect(all.passthrough).toEqual(['-p-5', 'input'])
    // with `p` in the schema, the group is not given, nor its `-5` after `--`
    const withP = parse(argv, {
      args: { p: { type: 'boolean', short: 'p' } },
      allowCompatible: true,
      passthrough: true
    })
    expect(withP.values).toEqual({ p: true })
    expect(withP.rest).toEqual(['-5', 'input'])
    expect(withP.passthroughIndices).toEqual([1])
    expect(withP.passthrough).toEqual(['input'])
  })

  test.each([
    // the schema takes the `-5` of the group, or nothing after `--`, or everything after it
    { argv: ['-p-5', 'a', 'b'], file: '-5', rest: ['a', 'b'], passthrough: ['a', 'b'] },
    { argv: ['x', '-p-5', 'a'], file: 'x', rest: ['-5', 'a'], passthrough: ['a'] },
    { argv: ['-p-5'], file: '-5', rest: [], passthrough: [] },
    // the group is given whole when one of its options is not in the schema
    { argv: ['-q-5x', 'a'], file: '-5', rest: ['-x', 'a'], passthrough: ['-q-5x', 'a'] },
    // no letter is after the `-`
    { argv: ['-p-', 'a', 'b'], file: 'a', rest: ['b'], passthrough: ['b'] }
  ])(
    'with allowCompatible and positionalsFromRest, $argv gives $passthrough',
    ({ argv, file, rest, passthrough }) => {
      const result = parse(argv, {
        args: { p: { type: 'boolean', short: 'p' }, file: { type: 'positional' } },
        allowCompatible: true,
        passthrough: true,
        positionalsFromRest: true
      })
      expect(result.values.file).toBe(file)
      expect(result.rest).toEqual(rest)
      expect(result.passthrough).toEqual(passthrough)
      expect(result.passthroughIndices.map(index => argv[index])).toEqual(passthrough)
    }
  )

  test('gives the arguments as they were tokenized, even if a parse function changes them', () => {
    const argv = ['--env', 'ci', 'src']
    const { values, passthrough, passthroughIndices } = parse(argv, {
      args: {
        env: {
          type: 'string',
          parse: (value: string) => {
            argv.pop()
            return value
          }
        }
      },
      passthrough: true
    })
    expect(values).toEqual({ env: 'ci' })
    expect(argv).toEqual(['--env', 'ci'])
    expect(passthroughIndices).toEqual([2])
    expect(passthrough).toEqual(['src'])
  })
})
