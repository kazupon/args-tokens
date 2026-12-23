import { expectTypeOf, test } from 'vite-plus/test'
import { z } from 'zod/v4-mini'
import {
  ArgsValidationError,
  ArgsValidationErrorKeys,
  isArgsValidationError,
  resolveArgs
} from './resolver.ts'

import type {
  ArgExplicitlyProvided,
  Args,
  ArgSchema,
  ArgValues,
  ArgsValidationErrorCode,
  ExtractOptionValue,
  FilterArgs,
  ResolveArgs,
  ResolveArgValues
} from './resolver.ts'

test('ArgsValidationErrorCode', () => {
  expectTypeOf<ArgsValidationErrorCode>().toEqualTypeOf<
    (typeof ArgsValidationErrorKeys)[keyof typeof ArgsValidationErrorKeys]
  >()
  expectTypeOf<typeof ArgsValidationErrorKeys.invalidType>().toEqualTypeOf<'err:arg:invalid-type'>()
  expectTypeOf<
    typeof ArgsValidationErrorKeys.unexpectedValue
  >().toEqualTypeOf<'err:arg:unexpected-value'>()
  expectTypeOf<
    typeof ArgsValidationErrorKeys.missingValue
  >().toEqualTypeOf<'err:arg:missing-value'>()
  expectTypeOf<typeof ArgsValidationErrorKeys.conflict>().toEqualTypeOf<'err:arg:conflict'>()
  expectTypeOf<
    typeof ArgsValidationErrorKeys.invalidDefault
  >().toEqualTypeOf<'err:arg:invalid-default'>()
  expectTypeOf<
    typeof ArgsValidationErrorKeys.unexpectedPositional
  >().toEqualTypeOf<'err:arg:unexpected-positional'>()
  expectTypeOf<typeof ArgsValidationErrorKeys.tooSmall>().toEqualTypeOf<'err:arg:too-small'>()
  expectTypeOf<typeof ArgsValidationErrorKeys.tooLarge>().toEqualTypeOf<'err:arg:too-large'>()
  expectTypeOf<typeof ArgsValidationErrorKeys.tooShort>().toEqualTypeOf<'err:arg:too-short'>()
  expectTypeOf<typeof ArgsValidationErrorKeys.tooLong>().toEqualTypeOf<'err:arg:too-long'>()
  expectTypeOf<
    typeof ArgsValidationErrorKeys.patternMismatch
  >().toEqualTypeOf<'err:arg:pattern-mismatch'>()
})

test('isArgsValidationError', () => {
  const error: unknown = new ArgsValidationError('fallback', {
    code: ArgsValidationErrorKeys.customParse,
    values: {
      name: 'config'
    }
  })

  if (isArgsValidationError(error)) {
    expectTypeOf(error).toEqualTypeOf<ArgsValidationError>()
    expectTypeOf(error.code).toEqualTypeOf<ArgsValidationErrorCode | undefined>()
    expectTypeOf(error.values).toEqualTypeOf<Record<string, unknown>>()
  }
})

test('ExtractOptionValue', () => {
  // string type
  expectTypeOf<
    ExtractOptionValue<{
      type: 'string'
      short: 's'
    }>
  >().toEqualTypeOf<string>()
  expectTypeOf<
    ExtractOptionValue<{
      type: 'string'
      short: 's'
      multiple: true
    }>
  >().toEqualTypeOf<string[]>()

  // boolean type
  expectTypeOf<
    ExtractOptionValue<{
      type: 'boolean'
      short: 's'
    }>
  >().toEqualTypeOf<boolean>()
  expectTypeOf<
    ExtractOptionValue<{
      type: 'boolean'
      short: 's'
      multiple: true
    }>
  >().toEqualTypeOf<boolean[]>()

  // number type
  expectTypeOf<
    ExtractOptionValue<{
      type: 'number'
      short: 's'
    }>
  >().toEqualTypeOf<number>()
  expectTypeOf<
    ExtractOptionValue<{
      type: 'number'
      short: 's'
      multiple: true
    }>
  >().toEqualTypeOf<number[]>()

  // enum type
  expectTypeOf<
    ExtractOptionValue<{
      type: 'enum'
      short: 's'
      choices: ['a', 'b', 'c']
    }>
  >().toEqualTypeOf<'a' | 'b' | 'c'>()
  expectTypeOf<
    ExtractOptionValue<{
      type: 'enum'
      short: 's'
      choices: readonly ['a', 'b']
    }>
  >().toEqualTypeOf<'a' | 'b'>()
  expectTypeOf<
    ExtractOptionValue<{
      type: 'enum'
      short: 's'
    }>
  >().toEqualTypeOf<never>()
  expectTypeOf<
    ExtractOptionValue<{
      type: 'enum'
      short: 's'
      choices: ['a', 'b', 'c']
      multiple: true
    }>
  >().toEqualTypeOf<('a' | 'b' | 'c')[]>()

  // positional type
  expectTypeOf<
    ExtractOptionValue<{
      type: 'positional'
      short: 's'
    }>
  >().toEqualTypeOf<string>()

  // custom type
  expectTypeOf<
    ExtractOptionValue<{
      type: 'custom'
      parse: (value: string) => string[]
    }>
  >().toEqualTypeOf<string[]>()
  const _customDictionary = z.object({
    foo: z.string(),
    nest: z.object({
      bar: z.number()
    })
  })
  expectTypeOf<
    ExtractOptionValue<{
      type: 'custom'
      multiple: true
      parse: (value: string) => z.infer<typeof _customDictionary>
    }>
  >().toEqualTypeOf<
    {
      foo: string
      nest: {
        bar: number
      }
    }[]
  >()
})

test('ExtractOptionValue with parse priority', () => {
  // string with parse → infer from parse return type
  expectTypeOf<
    ExtractOptionValue<{
      type: 'string'
      parse: (value: string) => number
    }>
  >().toEqualTypeOf<number>()

  // number with parse → infer from parse return type
  expectTypeOf<
    ExtractOptionValue<{
      type: 'number'
      parse: (value: string) => string
    }>
  >().toEqualTypeOf<string>()

  // boolean with parse → infer from parse return type
  expectTypeOf<
    ExtractOptionValue<{
      type: 'boolean'
      parse: (value: string) => boolean
    }>
  >().toEqualTypeOf<boolean>()

  // boolean without parse → boolean (unchanged)
  expectTypeOf<
    ExtractOptionValue<{
      type: 'boolean'
    }>
  >().toEqualTypeOf<boolean>()

  // positional with parse → infer from parse return type
  expectTypeOf<
    ExtractOptionValue<{
      type: 'positional'
      parse: (value: string) => number
    }>
  >().toEqualTypeOf<number>()

  // positional without parse → string (unchanged)
  expectTypeOf<
    ExtractOptionValue<{
      type: 'positional'
    }>
  >().toEqualTypeOf<string>()
})

test('ArgSchema hidden metadata', () => {
  const hiddenString = {
    type: 'string',
    hidden: true
  } satisfies ArgSchema

  const visibleString = {
    type: 'string',
    hidden: false
  } satisfies ArgSchema

  expectTypeOf<ExtractOptionValue<typeof hiddenString>>().toEqualTypeOf<string>()
  expectTypeOf<ExtractOptionValue<typeof visibleString>>().toEqualTypeOf<string>()

  type HiddenArgs = {
    legacy: {
      type: 'string'
      hidden: true
    }
    command: {
      type: 'positional'
      hidden: true
    }
  }

  expectTypeOf<ArgValues<HiddenArgs>>().toEqualTypeOf<{
    legacy?: string
    command: string
  }>()
})

test('ArgSchema deprecated metadata', () => {
  const withText = {
    type: 'string',
    deprecated: 'Use --output.'
  } satisfies ArgSchema

  const withTrue = {
    type: 'boolean',
    deprecated: true
  } satisfies ArgSchema

  expectTypeOf<ExtractOptionValue<typeof withText>>().toEqualTypeOf<string>()
  expectTypeOf<ExtractOptionValue<typeof withTrue>>().toEqualTypeOf<boolean>()

  type DeprecatedArgs = {
    format: {
      type: 'string'
      deprecated: 'Use --output.'
    }
    target: {
      type: 'positional'
      deprecated: true
    }
  }

  expectTypeOf<ArgValues<DeprecatedArgs>>().toEqualTypeOf<{
    format?: string
    target: string
  }>()
})

test('FilterArgs', () => {
  expectTypeOf<
    FilterArgs<
      {
        help: {
          type: 'boolean'
          short: 'h'
        }
      },
      { help: true },
      'type'
    >
  >().toEqualTypeOf<{ help: true }>()

  expectTypeOf<
    FilterArgs<
      {
        help: {
          type: 'boolean'
          short: 'h'
        }
      },
      { help: true },
      'short'
    >
  >().toEqualTypeOf<{ help: true }>()

  expectTypeOf<
    FilterArgs<
      {
        order: {
          type: 'positional'
        }
      },
      { order: string },
      'type'
    >
  >().toEqualTypeOf<{ order: string }>()

  expectTypeOf<
    FilterArgs<
      {
        help: {
          type: 'boolean'
          short: 'h'
        }
      },
      { help: true },
      'required'
    >
  >().toEqualTypeOf<{}>()
})

test('ResolveArgValues', () => {
  // basic
  expectTypeOf<
    ResolveArgValues<
      {
        help: {
          type: 'boolean'
          short: 'h'
        }
      },
      { help: true }
    >
  >().toEqualTypeOf<{ help?: true }>()

  // required
  expectTypeOf<
    ResolveArgValues<
      {
        help: {
          type: 'boolean'
          short: 'h'
          required: true
        }
      },
      { help: true }
    >
  >().toEqualTypeOf<{ help: true }>()

  // default
  expectTypeOf<
    ResolveArgValues<
      {
        help: {
          type: 'boolean'
          short: 'h'
          default: false
        }
      },
      { help: false }
    >
  >().toEqualTypeOf<{ help: false }>()

  // enum & choices
  expectTypeOf<
    ResolveArgValues<
      {
        log: {
          type: 'enum'
          short: 'l'
          choices: ['debug', 'info', 'warn', 'error']
        }
      },
      { log: 'debug' }
    >
  >().toEqualTypeOf<{ log?: 'debug' }>()

  // positional
  expectTypeOf<
    ResolveArgValues<
      {
        order: {
          type: 'positional'
          short: 'o'
        }
      },
      { order: string }
    >
  >().toEqualTypeOf<{ order: string }>()

  // optional positional
  expectTypeOf<
    ResolveArgValues<
      {
        query: {
          type: 'positional'
          required: false
        }
      },
      { query: string }
    >
  >().toEqualTypeOf<{ query?: string }>()

  // positional with default
  expectTypeOf<
    ResolveArgValues<
      {
        query: {
          type: 'positional'
          default: 'select 1'
        }
      },
      { query: string }
    >
  >().toEqualTypeOf<{ query: string }>()

  // optional multiple positional
  expectTypeOf<
    ResolveArgValues<
      {
        files: {
          type: 'positional'
          multiple: true
        }
      },
      { files: string[] }
    >
  >().toEqualTypeOf<{ files?: string[] }>()

  // required multiple positional
  expectTypeOf<
    ResolveArgValues<
      {
        files: {
          type: 'positional'
          multiple: true
          required: true
        }
      },
      { files: string[] }
    >
  >().toEqualTypeOf<{ files: string[] }>()
})

test('ArgValues', () => {
  type Args = {
    help: {
      type: 'boolean'
      short: 'h'
    }
    version: {
      type: 'boolean'
      short: 'v'
    }
    port: {
      type: 'number'
      short: 'n'
      default: 8080
    }
    host: {
      type: 'string'
      short: 'o'
      required: true
    }
    define: {
      type: 'string'
      short: 'd'
      multiple: true
    }
    log: {
      type: 'enum'
      short: 'l'
      choices: ['debug', 'info', 'warn', 'error']
    }
    order: {
      type: 'positional'
      short: 'o'
    }
    csv: {
      type: 'custom'
      parse: (value: string) => string[]
    }
    query: {
      type: 'positional'
      required: false
    }
    files: {
      type: 'positional'
      multiple: true
    }
    count: {
      type: 'positional'
      required: false
      parse: (value: string) => number
    }
  }

  expectTypeOf<ArgValues<Args>>().toEqualTypeOf<{
    help?: boolean
    version?: boolean
    port: number
    host: string
    define?: string[]
    log?: 'debug' | 'info' | 'warn' | 'error'
    order: string
    csv?: string[]
    query?: string
    files?: string[]
    count?: number
  }>()

  // a multiple argument with a default always has a value, which is an array
  expectTypeOf<
    ArgValues<{
      tag: {
        type: 'string'
        multiple: true
        default: 'latest'
      }
      files: {
        type: 'positional'
        multiple: true
        default: 'index.js'
      }
    }>
  >().toEqualTypeOf<{ tag: string[]; files: string[] }>()

  // a default does not replace what parse returns, so the value type has what parse can return
  expectTypeOf<
    ArgValues<{
      proxy: {
        type: 'custom'
        parse: (value: string) => string | undefined
        default: 'x'
      }
    }>
  >().toEqualTypeOf<{ proxy: string | undefined }>()
})

test('ArgValues types a positional argument whose required may be false as optional', () => {
  expectTypeOf<
    ArgValues<{
      flag: { type: 'positional'; required: boolean }
      nothing: { type: 'positional'; required?: boolean }
    }>
  >().toEqualTypeOf<{ flag?: string; nothing: string }>()
})

test('ArgValues resolves each schema of a union on its own', () => {
  type Args = {
    raw: { type: 'number'; multiple: true } | { type: 'string' }
    kind: { type: 'number' } | { type: 'string' }
    level: { type: 'enum'; choices: ['a', 'b'] } | { type: 'boolean' }
    files: { type: 'positional'; multiple: true } | { type: 'positional' }
    name: { type: 'positional' } | { type: 'string'; required: true }
    port: { type: 'number'; default: 8080 } | { type: 'string' }
  }
  expectTypeOf<ArgValues<Args>>().toEqualTypeOf<{
    raw?: number[] | string
    kind?: number | string
    level?: 'a' | 'b' | boolean
    files?: string[] | string
    name: string
    port?: number | string
  }>()

  // a schema typed as any is present, as before
  expectTypeOf<ArgValues<{ legacy: any }>>().toEqualTypeOf<{ legacy: any }>()
})

test('ArgValues of type parameters can be converted with as to that of related arguments', () => {
  type Globals = { help: { type: 'boolean' } }
  function command<A extends Args>(values: ArgValues<Globals & A>) {
    return values as ArgValues<A>
  }
  function merge<A extends Args, B extends Args>(a: ArgValues<A>, b: ArgValues<B>) {
    return { ...a, ...b } as ArgValues<A & B>
  }
  type Name = { name: { type: 'string'; required: true } }
  expectTypeOf(command<Name>).returns.toEqualTypeOf<{ name: string }>()
  expectTypeOf(merge<Name, Globals>).returns.toEqualTypeOf<{ name: string; help?: boolean }>()
})

test('ArgValues of other arguments are not accepted in an object that holds them', () => {
  interface Context<A extends Args> {
    values: ArgValues<A>
  }
  type Name = { name: { type: 'string' } }
  type NameAndPort = { name: { type: 'string' }; port: { type: 'number'; required: true } }

  expectTypeOf<Context<NameAndPort>>().toExtend<Context<Name>>()
  expectTypeOf<Context<Name>>().not.toExtend<Context<NameAndPort>>()
})

test('ArgExplicitlyProvided', () => {
  type Args = {
    name: {
      type: 'string'
      short: 'n'
      default: 'John'
    }
    age: {
      type: 'number'
      short: 'a'
      default: 30
    }
    verbose: {
      type: 'boolean'
      short: 'v'
      default: false
    }
    regularOption: {
      type: 'string'
      short: 'r'
    }
    custom: {
      type: 'custom'
      parse: (value: string) => string[]
    }
  }

  expectTypeOf<ArgExplicitlyProvided<Args>>().toEqualTypeOf<{
    name: boolean
    age: boolean
    verbose: boolean
    regularOption: boolean
    custom: boolean
  }>()
})

test('resolveArgs passthrough', () => {
  expectTypeOf<ResolveArgs['passthrough']>().toEqualTypeOf<boolean | undefined>()

  const args = { file: { type: 'positional' } } as const satisfies Args
  // with `passthrough: true`, the result has `passthroughIndices`
  const withPassthrough = resolveArgs(args, [], { passthrough: true })
  expectTypeOf(withPassthrough.passthroughIndices).toEqualTypeOf<number[]>()
  expectTypeOf(withPassthrough.values).toEqualTypeOf<{ file: string }>()
  // without it, or with `false`, the result does not have it
  expectTypeOf(resolveArgs(args, [])).not.toHaveProperty('passthroughIndices')
  expectTypeOf(resolveArgs(args, [], { passthrough: false })).not.toHaveProperty(
    'passthroughIndices'
  )
  // with a boolean, the result may have it
  const passthrough = Math.random() > 0.5
  expectTypeOf(resolveArgs(args, [], { passthrough }).passthroughIndices).toEqualTypeOf<
    number[] | undefined
  >()
})
