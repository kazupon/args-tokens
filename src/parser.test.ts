import { parseArgs as parseArgsNode } from 'node:util'
import { describe, expect, test } from 'vite-plus/test'
import { hasLongOptionPrefix, parseArgs } from './parser.ts'

describe('short options', () => {
  test.each(['-foo', '-xJAPAN', '-foo 1'])('%s', argv => {
    const args = argv.split(' ')
    const { tokens: expectTokens } = parseArgsNode({
      allowPositionals: true,
      strict: false,
      args,
      tokens: true
    })

    const actualTokens = parseArgs(args)
    expect(actualTokens).toEqual(expectTokens)
  })

  test('value with equal: -abc=1 2', () => {
    const args = ['-abc=1', '2']
    const { tokens: nodeTokens } = parseArgsNode({
      allowPositionals: true,
      strict: false,
      args,
      tokens: true
    })
    expect(nodeTokens).toMatchSnapshot('node:utils parseArgs')
    expect(nodeTokens[3]).toEqual({
      index: 0,
      inlineValue: undefined,
      kind: 'option',
      name: '=',
      rawName: '-=',
      value: undefined
    })
    expect(nodeTokens[4]).toEqual({
      index: 0,
      inlineValue: undefined,
      kind: 'option',
      name: '1',
      rawName: '-1',
      value: undefined
    })

    const tokens = parseArgs(args)
    expect(tokens).toMatchSnapshot('args-tokens parseArgs')
    expect(tokens[3]).toEqual({
      index: 0,
      inlineValue: true,
      kind: 'option',
      value: '1'
    })
  })

  test('value with equal compatible: -abc=1 2', () => {
    const args = ['-abc=1', '2']
    const { tokens: nodeTokens } = parseArgsNode({
      allowPositionals: true,
      strict: false,
      args,
      tokens: true
    })

    const tokens = parseArgs(args, { allowCompatible: true })
    expect(nodeTokens).toEqual(tokens)
  })

  describe('value after =', () => {
    test.each([
      { arg: '-p=-5', value: '-5' },
      { arg: '-n=-foo', value: '-foo' },
      { arg: '-n=--foo', value: '--foo' },
      { arg: '-n=--', value: '--' },
      { arg: '-n=-', value: '-' }
    ])('$arg keeps the value $value', ({ arg, value }) => {
      const name = arg.charAt(1)
      expect(parseArgs([arg])).toEqual([
        { kind: 'option', name, rawName: `-${name}`, index: 0 },
        { kind: 'option', index: 0, value, inlineValue: true }
      ])
    })

    test('the value goes to the last option of the group', () => {
      expect(parseArgs(['-ab=-1'])).toEqual([
        { kind: 'option', name: 'a', rawName: '-a', index: 0 },
        { kind: 'option', name: 'b', rawName: '-b', index: 0 },
        { kind: 'option', index: 0, value: '-1', inlineValue: true }
      ])
    })

    test.each([
      { argv: ['-n=', '-av'] },
      { argv: ['-n=-', '-av'] },
      { argv: ['-p=-5', '-av', 'x'] },
      { argv: ['-=5', '-av'] },
      { argv: ['-==5', '-av'] },
      { argv: ['-=--', '-av'] }
    ])('$argv does not change how the next argument is read', ({ argv }) => {
      expect(parseArgs(argv).filter(token => token.index === 1)).toEqual([
        { kind: 'option', name: 'a', rawName: '-a', index: 1 },
        { kind: 'option', name: 'v', rawName: '-v', index: 1 }
      ])
    })

    test.each(['-5', '-5.5', '--', '--foo', '---', '-', '-a=b', '-é', ' '])(
      'a value %s is read like any other value',
      value => {
        for (const group of ['-p', '-ab']) {
          const tokens = parseArgs([`${group}=${value}`, '-av'])
          const other = parseArgs([`${group}=q`, '-av'])
          expect(tokens).toEqual(
            other.map(token => (token.rawName == null ? { ...token, value } : token))
          )
        }
      }
    )

    test.each([
      { arg: '-n=a=b', value: 'a=b' },
      { arg: '-n==', value: '=' }
    ])('$arg keeps the value $value', ({ arg, value }) => {
      expect(parseArgs([arg])).toEqual([
        { kind: 'option', name: 'n', rawName: '-n', index: 0 },
        { kind: 'option', index: 0, value, inlineValue: true }
      ])
    })

    test('an empty value after = is a value too', () => {
      expect(parseArgs(['-n='])).toEqual([
        { kind: 'option', name: 'n', rawName: '-n', index: 0 },
        { kind: 'option', index: 0, value: '', inlineValue: true }
      ])
      expect(parseArgs(['-ab='])).toEqual([
        { kind: 'option', name: 'a', rawName: '-a', index: 0 },
        { kind: 'option', name: 'b', rawName: '-b', index: 0 },
        { kind: 'option', index: 0, value: '', inlineValue: true }
      ])
    })

    test('an empty value after = does not take the next argument', () => {
      expect(parseArgs(['-n=', 'x'])).toEqual([
        { kind: 'option', name: 'n', rawName: '-n', index: 0 },
        { kind: 'option', index: 0, value: '', inlineValue: true },
        { kind: 'positional', index: 1, value: 'x' }
      ])
    })

    test('a = with no option before it is an option name, as -= alone is', () => {
      expect(parseArgs(['-=5'])).toEqual([
        { kind: 'option', name: '=', rawName: '-=', index: 0 },
        { kind: 'option', name: '5', rawName: '-5', index: 0 }
      ])
      // a `=` after an option, `-=` included, starts the value of that option
      expect(parseArgs(['-==5'])).toEqual([
        { kind: 'option', name: '=', rawName: '-=', index: 0 },
        { kind: 'option', index: 0, value: '5', inlineValue: true }
      ])
    })

    test.each([
      { arg: '-==', rest: [{ kind: 'option', index: 0, value: '', inlineValue: true }] },
      { arg: '-=-5', rest: [{ kind: 'option', index: 0, value: '-5', inlineValue: false }] },
      {
        arg: '-=5=6',
        rest: [
          { kind: 'option', name: '5', rawName: '-5', index: 0 },
          { kind: 'option', index: 0, value: '6', inlineValue: true }
        ]
      }
    ])('$arg is read as -= and the rest of the group', ({ arg, rest }) => {
      expect(parseArgs([arg])).toEqual([
        { kind: 'option', name: '=', rawName: '-=', index: 0 },
        ...rest
      ])
    })

    test.each(['-=5', '-=abc', '-=5 -av', '-=x build'])(
      '%s, a group that starts with = and has no other = or -, gives the node:util tokens',
      argv => {
        const args = argv.split(' ')
        const { tokens } = parseArgsNode({
          allowPositionals: true,
          strict: false,
          args,
          tokens: true
        })
        expect(parseArgs(args)).toEqual(tokens)
      }
    )

    test('allowCompatible keeps the node:util tokens', () => {
      const args = ['-p=-5']
      const { tokens } = parseArgsNode({
        allowPositionals: true,
        strict: false,
        args,
        tokens: true
      })
      expect(parseArgs(args, { allowCompatible: true })).toEqual(tokens)
    })

    test('allowCompatible keeps the node:util tokens of an empty value after =', () => {
      const args = ['-n=', 'x']
      const { tokens } = parseArgsNode({
        allowPositionals: true,
        strict: false,
        args,
        tokens: true
      })
      expect(parseArgs(args, { allowCompatible: true })).toEqual(tokens)
    })
  })

  describe('value after -', () => {
    test.each([
      { arg: '-o-', value: '-' },
      { arg: '-p-5', value: '-5' },
      { arg: '-n-foo', value: '-foo' },
      { arg: '-n--', value: '--' },
      { arg: '-n--foo', value: '--foo' }
    ])('$arg gives the option the value $value from the -', ({ arg, value }) => {
      const name = arg.charAt(1)
      expect(parseArgs([arg])).toEqual([
        { kind: 'option', name, rawName: `-${name}`, index: 0 },
        { kind: 'option', index: 0, value, inlineValue: false }
      ])
    })

    test('the value goes to the last option of the group', () => {
      expect(parseArgs(['-ab-c'])).toEqual([
        { kind: 'option', name: 'a', rawName: '-a', index: 0 },
        { kind: 'option', name: 'b', rawName: '-b', index: 0 },
        { kind: 'option', index: 0, value: '-c', inlineValue: false }
      ])
      // `=` after the `-` is part of the value
      expect(parseArgs(['-a-b=5'])).toEqual([
        { kind: 'option', name: 'a', rawName: '-a', index: 0 },
        { kind: 'option', index: 0, value: '-b=5', inlineValue: false }
      ])
    })

    test('the arguments after the group keep their index', () => {
      expect(parseArgs(['-n-foo', '--verbose', 'file'])).toEqual([
        { kind: 'option', name: 'n', rawName: '-n', index: 0 },
        { kind: 'option', index: 0, value: '-foo', inlineValue: false },
        { kind: 'option', name: 'verbose', rawName: '--verbose', index: 1 },
        { kind: 'positional', index: 2, value: 'file' }
      ])
    })

    test('a - after a leading = starts the value of -=', () => {
      expect(parseArgs(['-=-v-'])).toEqual([
        { kind: 'option', name: '=', rawName: '-=', index: 0 },
        { kind: 'option', index: 0, value: '-v-', inlineValue: false }
      ])
    })

    test('a group after a group with - keeps its own inlineValue', () => {
      expect(parseArgs(['-o-', '-v=false'])).toEqual([
        { kind: 'option', name: 'o', rawName: '-o', index: 0 },
        { kind: 'option', index: 0, value: '-', inlineValue: false },
        { kind: 'option', name: 'v', rawName: '-v', index: 1 },
        { kind: 'option', index: 1, value: 'false', inlineValue: true }
      ])
    })

    test('a - after = is part of the value written with =', () => {
      expect(parseArgs(['-a=b-c'])).toEqual([
        { kind: 'option', name: 'a', rawName: '-a', index: 0 },
        { kind: 'option', index: 0, value: 'b-c', inlineValue: true }
      ])
    })

    test.each([{ argv: ['-o-', 'x'] }, { argv: ['-n-foo', '-v'] }])(
      'allowCompatible keeps the node:util tokens of $argv',
      ({ argv }) => {
        const { tokens } = parseArgsNode({
          allowPositionals: true,
          strict: false,
          args: argv,
          tokens: true
        })
        expect(parseArgs(argv, { allowCompatible: true })).toEqual(tokens)
      }
    )
  })
})

describe('long options', () => {
  test.each(['--foo', '--foo bar', '--foo=bar', '--foo=bar baz', '--foo-bar=baz qux'])(
    `%s`,
    argv => {
      const args = argv.split(' ')
      const { tokens: expectTokens } = parseArgsNode({
        allowPositionals: true,
        strict: false,
        args,
        tokens: true
      })

      const actualTokens = parseArgs(args)
      expect(actualTokens).toEqual(expectTokens)
    }
  )
})

describe('long option with an empty name', () => {
  // `--=` and `--=x`, with no other `=`, are long options named `=` and `=x`
  test.each(['--==', '--=x=y', '--== x', '--=', '--=x'])('%s gives the node:util tokens', argv => {
    const args = argv.split(' ')
    const { tokens } = parseArgsNode({
      allowPositionals: true,
      strict: false,
      args,
      tokens: true
    })
    expect(parseArgs(args)).toEqual(tokens)
    expect(parseArgs(args, { allowCompatible: true })).toEqual(tokens)
  })

  test('the name is empty and the raw name is --', () => {
    expect(parseArgs(['--=x=y'])).toEqual([
      { kind: 'option', name: '', rawName: '--', index: 0, value: 'x=y', inlineValue: true }
    ])
  })

  test('-=--== does not give it: the rest of the group after -= is the value of -=', () => {
    expect(parseArgs(['-=--=='])).toEqual([
      { kind: 'option', name: '=', rawName: '-=', index: 0 },
      { kind: 'option', index: 0, value: '--==', inlineValue: false }
    ])
  })

  test('hasLongOptionPrefix() stays false for --, the option terminator', () => {
    expect(hasLongOptionPrefix('--')).toBe(false)
    expect(hasLongOptionPrefix('--=')).toBe(true)
  })
})

test('long option followed by value containing "--" (e.g. --custom-property)', () => {
  const args = ['--foo', 'include double hyphen e.g. --custom-property']
  const { tokens: expectTokens } = parseArgsNode({
    allowPositionals: true,
    strict: false,
    args,
    tokens: true
  })

  const actualTokens = parseArgs(args)
  expect(actualTokens).toEqual(expectTokens)
})

test('positional arguments', () => {
  const args = ['1', '2', '3']
  const { tokens: expectTokens } = parseArgsNode({
    allowPositionals: true,
    strict: false,
    args,
    tokens: true
  })

  const actualTokens = parseArgs(args)
  expect(actualTokens).toEqual(expectTokens)
})

test('complex options', () => {
  const args = [
    '-x',
    '--foo',
    '1',
    '-y',
    '2',
    '--bar=3',
    // '-z=4',
    '--baz',
    '-abcfFILE',
    '5',
    'false',
    'true',
    '--',
    '--x',
    '6',
    '7',
    '8',
    '9',
    '10'
  ]
  const { tokens: expectTokens } = parseArgsNode({
    allowPositionals: true,
    strict: false,
    args,
    tokens: true
  })

  const actualTokens = parseArgs(args)
  expect(actualTokens).toEqual(expectTokens)
})

test('option terminator', () => {
  const args = ['--a', '--', '--x', '1', '-a']
  const { tokens: expectTokens } = parseArgsNode({
    allowPositionals: true,
    strict: false,
    args,
    tokens: true
  })

  const actualTokens = parseArgs(args)
  expect(actualTokens).toEqual(expectTokens)
})

describe('allowNegativeNumbers', () => {
  test.each(['-1', '-15', '-.5', '-1e3', '-7d', '-5=3', '-33.86,151.21', '-23.56,-46.65'])(
    '%s is a positional argument, not short options',
    arg => {
      expect(parseArgs([arg], { allowNegativeNumbers: true })).toEqual([
        { kind: 'positional', index: 0, value: arg }
      ])
      // without it, the first character is a short option
      expect(parseArgs([arg])[0]).toEqual({
        kind: 'option',
        name: arg.charAt(1),
        rawName: arg.slice(0, 2),
        index: 0
      })
    }
  )

  test.each(['-', '-a', '-a5', '-p-5', '-p=-5', '-.', '-.x', '-..5', '-=5', '--5', '--', '15', ''])(
    '%o, which does not start with a negative number, keeps its tokens',
    arg => {
      expect(parseArgs([arg, 'x'], { allowNegativeNumbers: true })).toEqual(parseArgs([arg, 'x']))
    }
  )

  test('the arguments around it keep their tokens and indexes', () => {
    const args = ['--foo', '-15', '-ab', '-.5', 'x', '--', '-1']
    expect(parseArgs(args, { allowNegativeNumbers: true })).toEqual([
      { kind: 'option', name: 'foo', rawName: '--foo', index: 0 },
      { kind: 'positional', index: 1, value: '-15' },
      { kind: 'option', name: 'a', rawName: '-a', index: 2 },
      { kind: 'option', name: 'b', rawName: '-b', index: 2 },
      { kind: 'positional', index: 3, value: '-.5' },
      { kind: 'positional', index: 4, value: 'x' },
      { kind: 'option-terminator', index: 5 },
      { kind: 'positional', index: 6, value: '-1' }
    ])
  })

  test('works with allowCompatible, which would split the argument at its second -', () => {
    const args = ['-23.56,-46.65', '-a', 'x']
    expect(parseArgs(args, { allowCompatible: true, allowNegativeNumbers: true })).toEqual([
      { kind: 'positional', index: 0, value: '-23.56,-46.65' },
      { kind: 'option', name: 'a', rawName: '-a', index: 1 },
      { kind: 'positional', index: 2, value: 'x' }
    ])
  })
})

test('reads the arguments that the iterator of an array gives', () => {
  // as when the arguments were copied with a spread
  const args = ['--version']
  Object.defineProperty(args, Symbol.iterator, {
    value: function* () {
      yield '--help'
    }
  })
  expect(parseArgs(args).map(token => token.name)).toEqual(['help'])
})

test.each([
  { label: 'an array', arg: ['--foo'] },
  { label: 'an empty array', arg: [] },
  { label: 'a function', arg: () => '--foo' },
  { label: 'a number', arg: 5 }
])('throws for an argument that is not a string: $label', ({ arg }) => {
  // even one with a `length`, which must not become the value of a positional argument
  expect(() => parseArgs([arg as unknown as string])).toThrow(TypeError)
})
