/**
 * Entry point of argument options resolver.
 *
 * @module
 */

/**
 * @author kazuya kawaguchi (a.k.a. kazupon)
 * @license MIT
 */

import { PURE_PARSE } from './internal.ts'
import { isShortOption } from './parser.ts'
import { formatChoices, kebabnize } from './utils.ts'

import type { ArgToken } from './parser.ts'

/**
 * An argument schema definition for command-line argument parsing.
 *
 * This schema is similar to the schema of Node.js `util.parseArgs` but with extended features:
 * - Additional `required`, `description`, `hidden`, and `deprecated` properties
 * - Extended `type` support: 'string', 'boolean', 'number', 'enum', 'positional', 'custom'
 * - Simplified `default` property (single type, not union types)
 *
 * @example
 * Basic string argument:
 * ```ts
 * const schema: ArgSchema = {
 *   type: 'string',
 *   description: 'Server hostname',
 *   default: 'localhost'
 * }
 * ```
 *
 * @example
 * Required number argument with alias:
 * ```ts
 * const schema: ArgSchema = {
 *   type: 'number',
 *   short: 'p',
 *   description: 'Port number to listen on',
 *   required: true
 * }
 * ```
 *
 * @example
 * Enum argument with choices:
 * ```ts
 * const schema: ArgSchema = {
 *   type: 'enum',
 *   choices: ['info', 'warn', 'error'],
 *   description: 'Logging level',
 *   default: 'info'
 * }
 * ```
 */
export interface ArgSchema {
  /**
   * Type of the argument value.
   *
   * - `'string'`: Text value
   * - `'boolean'`: `true`/`false` flag (can be negatable with `--no-` prefix). `--flag=true` and
   *   `--flag=false` set the value explicitly; any other value after `=` is a type error
   * - `'number'`: Numeric value (parsed as integer or float)
   * - `'enum'`: One of predefined string values (requires `choices` property, unless the argument
   *   has a `parse` function)
   * - `'positional'`: Non-option argument by position
   * - `'custom'`: Custom parsing with user-defined `parse` function
   *
   * Any other `type`, or no `type`, is a mistake that only untyped code can make: if the argument
   * has no `parse` function, {@link resolveArgs} and `parse()` throw an `Error`, whether or not the
   * argument is given.
   *
   * @example
   * Different argument types:
   * ```ts
   * {
   *   name: { type: 'string' },        // --name value
   *   verbose: { type: 'boolean' },     // --verbose (--no-verbose needs negatable: true)
   *   port: { type: 'number' },         // --port 3000
   *   level: { type: 'enum', choices: ['debug', 'info'] },
   *   file: { type: 'positional' },     // first positional arg
   *   config: { type: 'custom', parse: JSON.parse }
   * }
   * ```
   */
  type: 'string' | 'boolean' | 'number' | 'enum' | 'positional' | 'custom'
  /**
   * Single character alias for the long option name.
   *
   * As example, allows users to use `-x` instead of `--extended-option`.
   * Only valid for non-positional argument types.
   *
   * @example
   * Short alias usage:
   * ```ts
   * {
   *   verbose: {
   *     type: 'boolean',
   *     short: 'v'  // Enables both --verbose and -v
   *   },
   *   port: {
   *     type: 'number',
   *     short: 'p'  // Enables both --port 3000 and -p 3000
   *   }
   * }
   * ```
   */
  short?: string
  /**
   * Human-readable description of the argument's purpose.
   *
   * Used for help text generation and documentation.
   * Should be concise but descriptive enough to understand the argument's role.
   *
   * @example
   * Descriptive help text:
   * ```ts
   * {
   *   config: {
   *     type: 'string',
   *     description: 'Path to configuration file'
   *   },
   *   timeout: {
   *     type: 'number',
   *     description: 'Request timeout in milliseconds'
   *   }
   * }
   * ```
   */
  description?: string
  /**
   * Hide the argument from generated help or usage output.
   *
   * This is metadata for renderers. It does not affect parsing, validation,
   * required checks, defaults, conflicts, or resolved values.
   *
   * @example
   * Hidden compatibility option:
   * ```ts
   * {
   *   legacy: {
   *     type: 'string',
   *     hidden: true,
   *     description: 'Deprecated compatibility option'
   *   }
   * }
   * ```
   */
  hidden?: boolean
  /**
   * Mark the argument as deprecated: `true`, or a text that tells what to use instead, such as
   * `'Use --output.'`.
   *
   * Like {@link ArgSchema.hidden}, this is metadata for the tools that read the schema, such as a CLI
   * framework that warns when a deprecated argument is given and leaves it out of the help. It does
   * not affect parsing, validation, required checks, defaults, conflicts, or resolved values: a
   * deprecated argument still works. `false`, like leaving it out, means that the argument is not
   * deprecated.
   *
   * @example
   * The old name of an option, kept while the scripts that use it move to the new one:
   * ```ts
   * {
   *   output: {
   *     type: 'string',
   *     description: 'Output format'
   *   },
   *   format: {
   *     type: 'string',
   *     deprecated: 'Use --output.'
   *   }
   * }
   * ```
   */
  deprecated?: boolean | string
  /**
   * Marks the argument as required.
   *
   * When `true`, the argument must be provided by the user. If it is missing, the error is an
   * `ArgResolveError` with type 'required' and the code `err:arg:required-option`
   * ({@link ArgsValidationErrorKeys}.requiredOption), or `err:arg:required-positional`
   * ({@link ArgsValidationErrorKeys}.requiredPositional) for a positional argument. Its
   * `values` has the `displayName` as in the message, such as `'--name'` for an option
   * (`'--name' or '-n'` with the short name `n`) and `'file'` for a positional argument, and
   * the `name`, which is the schema key.
   * An option that is given without a value is reported as `err:arg:missing-value`
   * ({@link ArgsValidationErrorKeys}.missingValue) instead, because the option itself was given.
   * An explicit empty value, such as `--name=` or `-n ''`, is still reported as required, but the
   * option counts as given: it is `true` in `explicit` and takes part in conflicts, as any other
   * given option does.
   *
   * For single-value positional arguments, omitting `required` keeps the argument required for
   * compatibility, unless it has a `default`, which makes it optional. A `multiple` positional
   * argument is optional unless `required: true` is set. Set `required: false` to make a positional
   * argument explicitly optional. Optional positional arguments leave enough input values for later
   * required positional arguments before consuming a value.
   *
   * In the type of the values, such as {@link ArgValues}, a single-value positional argument whose
   * `required` may be `false`, such as one of type `boolean`, is optional, as it may be missing,
   * unless it has a `default`. An optional `required` of type `boolean`, as declared here, says
   * nothing, and keeps it required. TypeScript widens a `required: true` to `boolean` in a schema
   * written apart from the call, such as `{ type: 'positional' as const, required: true }`, which
   * types the argument as optional: write such a schema `as const`.
   *
   * @example
   * Required arguments:
   * ```ts
   * {
   *   input: {
   *     type: 'string',
   *     required: true,  // Must be provided: --input file.txt
   *     description: 'Input file path'
   *   },
   *   source: {
   *     type: 'positional',
   *     required: true   // First positional argument must exist
   *   }
   * }
   * ```
   */
  required?: boolean
  /**
   * Allows the argument to accept multiple values.
   *
   * When `true`, the resolved value becomes an array. When the argument is not given and has no
   * `default`, its value is `undefined`, not an empty array.
   * For options: can be specified multiple times (--tags foo --tags bar)
   * For positional: collects remaining positional arguments after preserving values for
   * later required positional arguments.
   *
   * Note: Only `true` is allowed (not `false`) to make intent explicit.
   *
   * @example
   * Multiple values:
   * ```ts
   * {
   *   tags: {
   *     type: 'string',
   *     multiple: true,  // --tags foo --tags bar → ['foo', 'bar']
   *     description: 'Tags to apply'
   *   },
   *   files: {
   *     type: 'positional',
   *     multiple: true   // Collects all remaining positional args
   *   }
   * }
   * ```
   */
  multiple?: true
  /**
   * Enables negation for boolean arguments using `--no-` prefix.
   *
   * When `true`, allows users to explicitly set the boolean to `false`
   * using `--no-option-name`. When `false` or omitted, only positive
   * form is available.
   *
   * Only applicable to `type: 'boolean'` arguments.
   *
   * The negated name is always `no-` followed by the full option name. An option named
   * `no-cache` is negated by `--no-no-cache`, and `--no-cache` sets it to `true`.
   *
   * The negated form does not take a value. `--no-flag=<value>` is reported as
   * `err:arg:unexpected-value` ({@link ArgsValidationErrorKeys}.unexpectedValue).
   *
   * @example
   * Negatable boolean:
   * ```ts
   * {
   *   color: {
   *     type: 'boolean',
   *     negatable: true,
   *     default: true,
   *     description: 'Enable colorized output'
   *   }
   *   // Usage: --color (true), --no-color (false)
   * }
   * ```
   */
  negatable?: boolean
  /**
   * Array of allowed string values for enum-type arguments.
   *
   * Required when `type: 'enum'`, unless the argument has a `parse` function: if `choices` is
   * missing or not an array, {@link resolveArgs} and `parse()` throw a `TypeError`, whether or not
   * the argument is given. With a `parse` function and no `choices`, the value is passed to the
   * function as for a `string` argument with a `parse` function.
   *
   * The argument value must be one of these choices, otherwise the error is an `ArgResolveError`
   * with type 'type' and the code `err:arg:invalid-choice`
   * ({@link ArgsValidationErrorKeys}.invalidChoice).
   *
   * The value is checked before `parse` is called, so a `parse` function receives only one of
   * these choices and can change it, for example to upper case.
   *
   * Supports both mutable arrays and readonly arrays for type safety.
   *
   * @example
   * Enum choices:
   * ```ts
   * {
   *   logLevel: {
   *     type: 'enum',
   *     choices: ['debug', 'info', 'warn', 'error'] as const,
   *     default: 'info',
   *     description: 'Logging verbosity level'
   *   },
   *   format: {
   *     type: 'enum',
   *     choices: ['json', 'yaml', 'toml'],
   *     description: 'Output format'
   *   }
   * }
   * ```
   */
  choices?: string[] | readonly string[]
  /**
   * Default value used when the argument is not provided. An option that is given without a value,
   * or with a value that is rejected, also gets its default, along with the error.
   *
   * The type must match the argument's `type` property:
   * - `string` type: string default
   * - `boolean` type: boolean default
   * - `number` type: number default
   * - `enum` type: one of the `choices` values, or a value that a `parse` of your own returns
   * - `positional`/`custom` type: string, boolean, or number default
   *
   * The default is used as is and never goes through `parse`, including when an option is given
   * without a value. An explicit empty value, such as `--name=` or `-n ''`, is a value, not a
   * missing one: a `string` option without `parse` gets `''` instead of the default, unless it is
   * `required`. What `parse` returns is a value too, even `undefined` or `null`, and the default
   * does not replace it.
   *
   * The value of a `multiple` argument is an array, so its default becomes the only element of the
   * array: `default: 'latest'` gives `['latest']`.
   *
   * The default of an `enum` option with `choices` is checked when it would be used, that is, when
   * no value from the command line is used: one that is not one of the choices is reported as an
   * `ArgResolveError` with type 'type' and the code `err:arg:invalid-default`
   * ({@link ArgsValidationErrorKeys}.invalidDefault), and is not used. With a `parse` function of
   * your own, or a `map()` transform, the default is a value that the function returns, which need
   * not be one of the choices, and it is not checked. `choice()` returns the value as is, so its
   * default is checked.
   *
   * For positional arguments, `multiple` ones included, the default is used when no value is left
   * for the argument: when the positional values run out, or when the remaining ones are preserved
   * for later required positional arguments. With `required: true`, the default is not used, and
   * the argument is reported as required instead.
   *
   * @example
   * Default values by type:
   * ```ts
   * {
   *   host: {
   *     type: 'string',
   *     default: 'localhost'  // string default
   *   },
   *   verbose: {
   *     type: 'boolean',
   *     default: false        // boolean default
   *   },
   *   port: {
   *     type: 'number',
   *     default: 8080         // number default
   *   },
   *   level: {
   *     type: 'enum',
   *     choices: ['low', 'high'],
   *     default: 'low'        // must be in choices
   *   }
   * }
   * ```
   */
  default?: string | boolean | number
  /**
   * Converts the argument name from camelCase to kebab-case for CLI usage.
   *
   * When `true`, a property like `maxCount` becomes available as `--max-count`.
   * This allows [CAC](https://github.com/cacjs/cac) user-friendly property names while maintaining CLI conventions.
   *
   * The `toKebab` option of {@link resolveArgs} and `parse()` applies it to all arguments, as in
   * `resolveArgs(args, tokens, { toKebab: true })`.
   *
   * Note: Only `true` is allowed (not `false`) to make intent explicit.
   *
   * @example
   * Kebab-case conversion:
   * ```ts
   * {
   *   maxRetries: {
   *     type: 'number',
   *     toKebab: true,        // Accessible as --max-retries
   *     description: 'Maximum retry attempts'
   *   },
   *   enableLogging: {
   *     type: 'boolean',
   *     toKebab: true         // Accessible as --enable-logging
   *   }
   * }
   * ```
   */
  toKebab?: true
  /**
   * Names of other arguments that conflict with this argument.
   *
   * When this argument is used together with any of the conflicting arguments, the error is an
   * `ArgResolveError` with type 'conflict' and the code `err:arg:conflict`
   * ({@link ArgsValidationErrorKeys}.conflict). Its `values` has the `displayName` and `name` of
   * the argument whose `conflicts` names the other one, and the `conflictDisplayName` and
   * `conflictName` of the other one. `displayName` and `conflictDisplayName` show an option as
   * it was written, such as `'-p'`, and `name` and `conflictName` are the schema keys. When both
   * name each other, `name` is the one that comes first in the schema.
   *
   * A positional argument can be on either side, such as `[file]` and `--stdin`. It conflicts when
   * it is given, and it is shown by its name, such as `'file'` (in kebab-case with `toKebab`), as
   * in its other errors. The message names the argument given as `name` first:
   * `'file' conflicts with '--stdin'` or `'--stdin' conflicts with 'file'`.
   *
   * Conflicts only need to be defined on one side - if option A defines a conflict
   * with option B, the conflict is automatically detected when both are used,
   * regardless of whether B also defines a conflict with A.
   *
   * Supports both single option name or array of option names.
   * Option names must match the property keys in the schema object exactly
   * (no automatic conversion between camelCase and kebab-case).
   *
   * @example
   * Single conflict (bidirectional definition):
   * ```ts
   * {
   *   summer: {
   *     type: 'boolean',
   *     conflicts: 'autumn'  // Cannot use --summer with --autumn
   *   },
   *   autumn: {
   *     type: 'boolean',
   *     conflicts: 'summer'  // Can define on both sides for clarity
   *   }
   * }
   * ```
   *
   * @example
   * Single conflict (one-way definition):
   * ```ts
   * {
   *   summer: {
   *     type: 'boolean',
   *     conflicts: 'autumn'  // Only defined on summer side
   *   },
   *   autumn: {
   *     type: 'boolean'
   *     // No conflicts defined, but still cannot use with --summer
   *   }
   * }
   * // Usage: --summer --autumn reports an error
   * // Error: "'--summer' conflicts with '--autumn'"
   * ```
   *
   * @example
   * Multiple conflicts:
   * ```ts
   * {
   *   port: {
   *     type: 'number',
   *     conflicts: ['socket', 'pipe'],  // Cannot use with --socket or --pipe
   *     description: 'TCP port number'
   *   },
   *   socket: {
   *     type: 'string',
   *     conflicts: ['port', 'pipe'],    // Cannot use with --port or --pipe
   *     description: 'Unix socket path'
   *   },
   *   pipe: {
   *     type: 'string',
   *     conflicts: ['port', 'socket'],  // Cannot use with --port or --socket
   *     description: 'Named pipe path'
   *   }
   * }
   * // These three options are mutually exclusive
   * ```
   *
   * @example
   * With kebab-case conversion:
   * ```ts
   * {
   *   summerSeason: {
   *     type: 'boolean',
   *     toKebab: true,  // Accessible as --summer-season
   *     conflicts: 'autumnSeason'  // Must use property key, not CLI name
   *   },
   *   autumnSeason: {
   *     type: 'boolean',
   *     toKebab: true  // Accessible as --autumn-season
   *   }
   * }
   * // Error: "'--summer-season' conflicts with '--autumn-season'"
   * ```
   */
  conflicts?: string | string[]
  /**
   * Display name hint for help text generation.
   *
   * Provides a meaningful type hint for the argument value in help output.
   * Particularly useful for `type: 'custom'` arguments where the type
   * name would otherwise be unhelpful.
   *
   * For a `custom` option that is given without a value, it is also the `expected` in the `values`
   * of the `err:arg:missing-value` error ({@link ArgsValidationErrorKeys}.missingValue), which is
   * `'custom'` without it.
   *
   * @example
   * Metavar usage:
   * ```ts
   * {
   *   port: {
   *     type: 'custom',
   *     parse: (v: string) => parseInt(v, 10),
   *     metavar: 'integer',
   *     description: 'Port number (1-65535)'
   *   }
   * }
   * // Help output: --port <integer>  Port number (1-65535)
   * ```
   */
  metavar?: string
  /**
   * Custom parsing function, used in place of the parsing of the argument's `type`.
   *
   * Required when `type: 'custom'`: if it is missing or not a function, {@link resolveArgs} and
   * `parse()` throw a `TypeError`, whether or not the argument is given. The function receives the
   * raw string value and must return the parsed result. It should throw an Error (or subclass) if
   * parsing fails.
   *
   * The function's return type becomes the resolved argument type.
   *
   * `parse` is called synchronously, and what it returns becomes the value, even `undefined` or
   * `null`, so throw to reject a value. An `async` function returns a promise, and the promise
   * becomes the value as is: it is not awaited, and its rejection is not reported as an error.
   * Await the value, or each of its elements with `multiple` (for example with `Promise.all()`),
   * and handle the rejection yourself: a rejection that nothing handles is an unhandled rejection,
   * which ends a Node.js process by default.
   *
   * A `boolean` option calls `parse` with `'true'`, or `'false'` for the negated form. Other
   * options call it only with a value from the command line: when the option is given without a
   * value, `parse` is not called and the missing value is reported as `err:arg:missing-value`
   * ({@link ArgsValidationErrorKeys}.missingValue). When that error may suggest the argument after
   * the option as its value, such as `--port=-5` for `--port -5`, a `parse` function of your own
   * is not called to check it either: only the `parse` functions of `string()`, `number()`,
   * `integer()`, `float()` and `choice()`, which have no side effects, are called for that.
   * An explicit empty value, such as `--name=` or `-n=`, is passed as `''` unless
   * `required: true` is set.
   *
   * An `enum` option with `choices` calls it only with one of them. Any other value, an explicit
   * empty one included, is reported as `err:arg:invalid-choice`
   * ({@link ArgsValidationErrorKeys}.invalidChoice), except that a required option reports an
   * explicit empty value as required.
   *
   * @param value - Raw string value from command line
   * @returns Parsed value of any type
   * @throws {Error} Error or subclass when value is invalid
   *
   * @example
   * Custom parsing functions:
   * ```ts
   * {
   *   config: {
   *     type: 'custom',
   *     parse: (value: string) => {
   *       try {
   *         return JSON.parse(value)  // Parse JSON config
   *       } catch {
   *         throw new Error('Invalid JSON configuration')
   *       }
   *     },
   *     description: 'JSON configuration object'
   *   },
   *   date: {
   *     type: 'custom',
   *     parse: (value: string) => {
   *       const date = new Date(value)
   *       if (isNaN(date.getTime())) {
   *         throw new Error('Invalid date format')
   *       }
   *       return date
   *     }
   *   }
   * }
   * ```
   */
  parse?: (value: string) => any
}

/**
 * Machine-readable error codes for {@link ArgsValidationError}.
 *
 * Each code identifies a validation failure category and is also suitable as an
 * i18n resource key for localized rendering.
 *
 * A value that breaks a constraint of the options of a combinator is reported with a code of its
 * own: `tooSmall` and `tooLarge` for `min` and `max` of `number()`, `integer()` and `float()`,
 * `tooShort` and `tooLong` for `minLength` and `maxLength` of `string()`, and `patternMismatch` for
 * its `pattern`. What a `parse` function of your own throws is reported as `customParse`.
 *
 * {@link resolveArgs} and `parse()` do not report `unknownOption` or `unexpectedPositional`: a caller
 * that knows what a command takes, such as a CLI framework, reports them. An option that is not in the
 * schema takes the argument after it as its value, unless that argument is an option, and the value
 * is dropped: with no `foo` in the schema, `--foo bar` gives no positional argument. A positional
 * argument that the schema does not take stays in `positionals`, as the other positional arguments do.
 */
export const ArgsValidationErrorKeys = {
  requiredOption: 'err:arg:required-option',
  requiredPositional: 'err:arg:required-positional',
  invalidType: 'err:arg:invalid-type',
  invalidChoice: 'err:arg:invalid-choice',
  customParse: 'err:arg:custom-parse',
  unknownOption: 'err:arg:unknown-option',
  unexpectedValue: 'err:arg:unexpected-value',
  missingValue: 'err:arg:missing-value',
  conflict: 'err:arg:conflict',
  invalidDefault: 'err:arg:invalid-default',
  unexpectedPositional: 'err:arg:unexpected-positional',
  tooSmall: 'err:arg:too-small',
  tooLarge: 'err:arg:too-large',
  tooShort: 'err:arg:too-short',
  tooLong: 'err:arg:too-long',
  patternMismatch: 'err:arg:pattern-mismatch'
} as const

/**
 * A machine-readable argument validation error code.
 *
 * Each code is one of {@link ArgsValidationErrorKeys} and can also be used as
 * an i18n resource key.
 */
export type ArgsValidationErrorCode =
  (typeof ArgsValidationErrorKeys)[keyof typeof ArgsValidationErrorKeys]

/**
 * Brand that marks {@link ArgsValidationError} instances.
 *
 * The brand is looked up in the global symbol registry with `Symbol.for`, so it stays
 * identical across bundled copies of this module and across realms. It lets
 * {@link isArgsValidationError} recognize errors created by another copy of `args-tokens`,
 * where `instanceof` cannot match.
 */
const ARGS_VALIDATION_ERROR_BRAND: unique symbol = Symbol.for('args-tokens.ArgsValidationError')

/**
 * An error that contains structured metadata for argument validation failures.
 *
 * The `message` remains the English fallback message. Renderers can use `code`
 * and `values` to localize the error, falling back to `message` when localization
 * is unavailable.
 *
 * Each instance carries a non-enumerable brand keyed by
 * `Symbol.for('args-tokens.ArgsValidationError')`, which {@link isArgsValidationError}
 * uses to recognize instances created by another bundled copy of `args-tokens`.
 */
export class ArgsValidationError extends Error {
  /**
   * Machine-readable error code for this validation failure.
   *
   * This code can also be used as an i18n resource key.
   */
  readonly code?: ArgsValidationErrorCode | undefined
  /**
   * Interpolation values for `code`.
   */
  readonly values: Record<string, unknown>

  /**
   * Create an `ArgsValidationError` instance.
   *
   * @param message - fallback error message
   * @param options - structured validation metadata
   */
  constructor(
    message: string,
    options: {
      code?: ArgsValidationErrorCode
      values?: Record<string, unknown>
      cause?: unknown
    } = {}
  ) {
    super(message, { cause: options.cause })
    this.name = 'ArgsValidationError'
    this.code = options.code
    this.values = options.values ?? {}
    // Put the brand on each constructed instance as an own, non-configurable property.
    // `isArgsValidationError` accepts only an own brand, so objects that merely inherit it (for
    // example from a polluted prototype) are not recognized. Subclasses such as `ArgResolveError`
    // get the brand through `super()` and keep it even though they override `name`.
    Object.defineProperty(this, ARGS_VALIDATION_ERROR_BRAND, {
      value: true,
      enumerable: false,
      writable: false,
      configurable: false
    })
  }
}

/**
 * Check whether the given value is an {@link ArgsValidationError}.
 *
 * This guard also recognizes errors created by another bundled copy of `args-tokens`
 * (0.29.0 or later), where `instanceof` does not match. Such an error must have an own brand
 * keyed by `Symbol.for('args-tokens.ArgsValidationError')` set to `true`, and a `values` object.
 * The guard does not rely on `error.name`, so subclasses such as {@link ArgResolveError} that
 * override `name` are still recognized.
 *
 * The guard narrows to `ArgsValidationError` only. Across bundled copies,
 * `instanceof ArgResolveError` still does not match.
 *
 * @param error - value to check
 * @returns `true` when the value is an `ArgsValidationError`
 */
export function isArgsValidationError(error: unknown): error is ArgsValidationError {
  if (error instanceof ArgsValidationError) {
    return true
  }
  if (typeof error !== 'object' || error === null) {
    return false
  }
  // Accept only an own brand so an inherited one (e.g. a polluted prototype) cannot mark arbitrary
  // objects.
  if (
    !Object.hasOwn(error, ARGS_VALIDATION_ERROR_BRAND) ||
    (error as Record<PropertyKey, unknown>)[ARGS_VALIDATION_ERROR_BRAND] !== true
  ) {
    return false
  }
  // Require `values` so a forged brand cannot break callers that read it.
  const values = (error as { values?: unknown }).values
  return typeof values === 'object' && values !== null
}

/**
 * An object that contains {@link ArgSchema | argument schema}.
 *
 * This type is used to define the structure and validation rules for command line arguments.
 */
export interface Args {
  [option: string]: ArgSchema
}

/**
 * An object that contains the values of the arguments.
 *
 * The value of an argument whose schema is a union, such as
 * `strict ? multiple(integer()) : string()` with the combinators, is typed as a value of any of its
 * schemas: `number[] | string`. The argument is typed as present only when each schema of the
 * union gives it a value, with a default, with `required: true` or as a required positional
 * argument.
 *
 * When the type of one schema covers that of the other, as the type of `integer()` covers that of
 * `multiple(integer())`, TypeScript types a `?:` expression of them as the covering schema alone:
 * the value of `strict ? multiple(integer()) : integer()` is typed without the array, and
 * `strict ? multiple(positional()) : positional()` as present, although it may be missing. Give
 * each schema its own argument instead, or give the expression the type of both schemas with `as`,
 * as in `(strict ? many : one) as typeof many | typeof one` for `const many = multiple(integer())`
 * and `const one = integer()`.
 *
 * @typeParam T - {@link Args | Arguments} which is an object that defines the command line arguments.
 */
export type ArgValues<T> = T extends Args
  ? ResolveArgValues<
      T,
      {
        [Arg in keyof T]: ExtractOptionValue<T[Arg]>
      }
    >
  : {
      [option: string]: string | boolean | number | (string | boolean | number)[] | undefined
    }

/**
 * Extracts the value type from the argument schema.
 * For a union of schemas, it is the union of the value types of its schemas.
 *
 * @typeParam A - {@link ArgSchema | Argument schema} which is an object that defines command line arguments.
 *
 * @internal
 */
export type ExtractOptionValue<A extends ArgSchema> = A extends ArgSchema
  ? ExtractSchemaValue<A>
  : never

/**
 * The value type of one schema, which {@link ExtractOptionValue} takes for each schema of a union.
 */
type ExtractSchemaValue<A extends ArgSchema> = undefined extends A['parse']
  ? A['type'] extends 'string'
    ? ResolveOptionValue<A, string>
    : A['type'] extends 'boolean'
      ? ResolveOptionValue<A, boolean>
      : A['type'] extends 'number'
        ? ResolveOptionValue<A, number>
        : A['type'] extends 'positional'
          ? ResolveOptionValue<A, string>
          : A['type'] extends 'enum'
            ? A['choices'] extends string[] | readonly string[]
              ? ResolveOptionValue<A, A['choices'][number]>
              : never
            : A['type'] extends 'custom'
              ? never
              : ResolveOptionValue<A, string | boolean | number>
  : A['parse'] extends (value: string) => infer R
    ? ResolveOptionValue<A, R>
    : never

type ResolveOptionValue<A extends ArgSchema, T> = A['multiple'] extends true ? T[] : T

/**
 * Resolved argument values.
 *
 * Each argument is mapped as optional, and the ones that are present, as {@link IsPresentArg}
 * says, are mapped again as present. The optional mapping types a present argument as `unknown`:
 * TypeScript does not reduce an intersection such as
 * `(string | number[] | undefined) & (string | number[])`, of a value type that is a union with an
 * object type. It maps all the keys without renaming them, which lets TypeScript relate the values
 * of related type parameters, so that a conversion such as `values as ArgValues<A>` compiles.
 *
 * @typeParam A - {@link Arguments | Args} which is an object that defines the command line arguments.
 * @typeParam V - Resolvable argument values.
 *
 * @internal
 */
export type ResolveArgValues<A extends Args, V extends Record<keyof A, unknown>> = {
  -readonly [Arg in keyof A]?: IsPresentArg<A[Arg]> extends true ? unknown : V[Arg]
} & {
  -readonly [Arg in keyof A as IsPresentArg<A[Arg]> extends true ? Arg : never]: V[Arg]
} extends infer P
  ? { [K in keyof P]: P[K] }
  : never

/**
 * Whether an argument with the schema `S` has a value: with a default, with `required: true` or as
 * a required positional argument. For a union of schemas, only when each schema of the union has
 * one. A `default` or `required` typed as `any`, and a schema typed as `any`, count as giving a
 * value, as {@link FilterArgs} does.
 */
type IsPresentArg<S extends ArgSchema> = S extends ArgSchema
  ? true extends (S['default'] extends {} ? true : S['required'] extends true ? true : false)
    ? true
    : IsRequiredPositionalArg<S>
  : never

/**
 * Filters the arguments based on their default values.
 *
 * @typeParam A - {@link Args | Arguments}, which is an object that defines the command line arguments.
 * @typeParam V - Resolvable argument values.
 * @typeParam K - Key of the {@link ArgSchema | argument schema} to filter by.
 *
 * @internal
 */
export type FilterArgs<
  A extends Args,
  V extends Record<keyof A, unknown>,
  K extends keyof ArgSchema
> = {
  [
    Arg in keyof A as K extends 'required'
      ? A[Arg][K] extends true
        ? Arg
        : never
      : A[Arg][K] extends {}
        ? Arg
        : never
  ]: V[Arg]
}

/**
 * Filters positional arguments from the argument schema.
 *
 * @typeParam A - {@link Args | Arguments}, which is an object that defines the command line arguments.
 * @typeParam V - Resolvable argument values.
 *
 * @internal
 */
export type FilterPositionalArgs<A extends Args, V extends Record<keyof A, unknown>> = {
  [Arg in keyof A as IsRequiredPositionalArg<A[Arg]> extends true ? Arg : never]: V[Arg]
}

type IsRequiredPositionalArg<A extends ArgSchema> = A['type'] extends 'positional'
  ? A['multiple'] extends true
    ? A['required'] extends true
      ? true
      : false
    : MayBeUnrequired<A> extends true
      ? A['default'] extends {}
        ? true
        : false
      : true
  : false

/**
 * Whether the `required` of `A` may be `false`. An optional `required` of type `boolean`, as in
 * {@link ArgSchema}, says nothing, and is read as missing, so that a positional argument with it is
 * required. A `required` that `A` always has may be `false` when its type is `boolean` or
 * `boolean | undefined`.
 */
type MayBeUnrequired<A extends ArgSchema> = false extends A['required']
  ? [A] extends [{ required: unknown }]
    ? true
    : boolean | undefined extends A['required']
      ? false
      : true
  : false

/**
 * An arguments for {@link resolveArgs | resolve arguments}.
 */
export interface ResolveArgs {
  /**
   * Whether to group short arguments.
   *
   * When `true`, each letter of a short option group is an option, and a value goes to the last one:
   * `-vp 5` is `-v` and `-p` with `5`. When `false`, the other letters of a group are the value of its
   * first option, which then does not take the next argument: `-p5 file` is `-p` with `5` and the
   * positional `file`, and `-nfoo=bar` is `-n` with `foo=bar`. A boolean first option ignores the other
   * letters, so `-vs` is only `-v`.
   *
   * @see guideline 5 in https://pubs.opengroup.org/onlinepubs/9799919799/basedefs/V1_chap12.html
   *
   * @default false
   */
  shortGrouping?: boolean
  /**
   * Skip positional arguments index.
   *
   * @default -1
   */
  skipPositional?: number
  /**
   * Whether to convert the argument name to kebab-case. This option is applied to all arguments as `toKebab: true`, if set to `true`.
   *
   * @default false
   */
  toKebab?: boolean
  /**
   * Whether to give the arguments that the schema does not take, such as for a CLI that passes them
   * on to another program.
   *
   * When `true`, the result has `passthroughIndices`: the indexes, in the arguments given to
   * `parseArgs()`, of the arguments that the schema does not take, in ascending order. They are an
   * option that is not in the schema, with the argument that it takes as its value: as without
   * `passthrough`, it takes the next argument when it has no value of its own, such as `--bail=3`,
   * and that argument is not an option or `--`. A short option group with an option that is not in
   * the schema is given whole, as it was given, such as `-qk` with `q` in the schema, whose options
   * in the schema are still resolved. Without `shortGrouping`, a group is its first option, with the
   * other letters as its value, so it is given only when that option is not in the schema. A
   * positional argument that no positional argument of the schema takes, after the ones up to
   * `skipPositional`, and the arguments after `--`, but not `--` itself, are given too.
   *
   * An option of the schema, the argument that it takes as its value, and a positional argument that
   * the schema takes are not given. The indexes are given even when there are validation errors, as
   * `values` are. `parse()` also gives the arguments at the indexes, as `passthrough`.
   *
   * The indexes are the `index` of the tokens. With `allowCompatible`, `parseArgs()` splits a short
   * option group with `-` in it, such as `-p-5`, at an option terminator, as `node:util` does, and
   * the tokens after it have indexes past the arguments that they come from: the indexes after the
   * group can reach past the last argument. `parse()` leaves those out, which leaves the indexes of
   * the arguments after the group; the pieces of the group after its `-` are not given.
   *
   * Without it, the indexes are not collected, and the result has no `passthroughIndices`, as the
   * result of `parseArgs()` of `node:util` has `tokens` only with its `tokens` option.
   *
   * @default false
   */
  passthrough?: boolean
}

const SKIP_POSITIONAL_DEFAULT = -1

/**
 * How the raw name of an option token is written: neither form, such as the `--` of `--==`, a long
 * one, such as `--foo`, or a short one, such as `-f`.
 */
const OTHER_FORM = 0
const LONG_FORM = 1
const SHORT_FORM = 2

/**
 * An option on the command line, with the value that it takes.
 */
interface GivenOption {
  form: typeof OTHER_FORM | typeof LONG_FORM | typeof SHORT_FORM
  name: string | undefined
  rawName: string
  index: number
  value: string | undefined
  inlineValue: boolean | undefined
  /** Whether an option of the schema matches it. */
  matched: boolean
  /** The index of the argument that it takes as its value, or -1. */
  valueIndex: number
}

/** What reading a value gives when it is not valid, after its error is added. */
const INVALID: unique symbol = Symbol('invalid')

/**
 * Tracks which arguments were explicitly provided by the user.
 *
 * Each property is `true` when the argument is given on the command line, and `false` when it is
 * not, whether it has a default or not. An option is given when one of its forms is, such as
 * `--port`, `-p` or `--no-color`, even if its value is missing or rejected: the error is reported,
 * and if no value from the command line is used, its default, if any, fills in the value. A
 * positional argument is given when a positional value is used for it, even if `parse` rejects
 * the value: the error is reported, and its default is not used.
 *
 * @typeParam A - {@link Args | Arguments}, which is an object that defines the command line arguments.
 */
export type ArgExplicitlyProvided<A extends Args> = {
  [K in keyof A]: boolean
}

/**
 * Resolve command line arguments.
 *
 * @typeParam A - {@link Args | Arguments}, which is an object that defines the command line arguments.
 *
 * @param args - An arguments that contains {@link ArgSchema | arguments schema}.
 * @param tokens - An array of {@link ArgToken | tokens}.
 * @param resolveArgs - An arguments that contains {@link ResolveArgs | resolve arguments}.
 * @returns An object that contains the values of the arguments, positional arguments, rest arguments, {@link AggregateError | validation errors}, and explicit provision status.
 *
 * @example
 * ```typescript
 * // passed tokens: --port 3000
 *
 * const { values, explicit } = resolveArgs({
 *   port: {
 *     type: 'number',
 *     default: 8080
 *   },
 *   host: {
 *     type: 'string',
 *     default: 'localhost'
 *   }
 * }, parsedTokens)
 *
 * values.port // 3000
 * values.host // 'localhost'
 *
 * explicit.port // true (explicitly provided)
 * explicit.host // false (not provided, fallback to default)
 * ```
 */
export function resolveArgs<A extends Args>(
  args: A,
  tokens: ArgToken[],
  resolveArgs?: ResolveArgs & { passthrough?: false }
): {
  values: ArgValues<A>
  positionals: string[]
  rest: string[]
  error: AggregateError | undefined
  explicit: ArgExplicitlyProvided<A>
}
/**
 * Resolve command line arguments, and give the indexes of the arguments that the schema does not
 * take, with {@link ResolveArgs.passthrough | passthrough}.
 *
 * @typeParam A - {@link Args | Arguments}, which is an object that defines the command line arguments.
 *
 * @param args - An arguments that contains {@link ArgSchema | arguments schema}.
 * @param tokens - An array of {@link ArgToken | tokens}.
 * @param resolveArgs - An arguments that contains {@link ResolveArgs | resolve arguments}, with `passthrough: true`.
 * @returns An object that contains the values of the arguments, positional arguments, rest arguments, {@link AggregateError | validation errors}, explicit provision status, and the indexes of the arguments that the schema does not take.
 *
 * @example
 * ```typescript
 * // passed tokens: exec run.js --watch src
 *
 * const { values, passthroughIndices } = resolveArgs(
 *   { script: { type: 'positional' } },
 *   parsedTokens,
 *   { skipPositional: 0, passthrough: true }
 * )
 *
 * values.script // 'run.js'
 * passthroughIndices // [2, 3], the indexes of `--watch` and `src`
 * ```
 */
export function resolveArgs<A extends Args>(
  args: A,
  tokens: ArgToken[],
  resolveArgs: ResolveArgs & { passthrough: true }
): {
  values: ArgValues<A>
  positionals: string[]
  rest: string[]
  error: AggregateError | undefined
  explicit: ArgExplicitlyProvided<A>
  /**
   * The indexes, in the arguments given to `parseArgs()`, of the arguments that the schema does not
   * take, in ascending order. See {@link ResolveArgs.passthrough} for which arguments they are.
   */
  passthroughIndices: number[]
}
/**
 * Resolve command line arguments, with `passthrough` that may be `true` or not, such as a `boolean`.
 *
 * @typeParam A - {@link Args | Arguments}, which is an object that defines the command line arguments.
 *
 * @param args - An arguments that contains {@link ArgSchema | arguments schema}.
 * @param tokens - An array of {@link ArgToken | tokens}.
 * @param resolveArgs - An arguments that contains {@link ResolveArgs | resolve arguments}.
 * @returns The result of one of the overloads above, by whether `passthrough` is `true`.
 */
export function resolveArgs<A extends Args>(
  args: A,
  tokens: ArgToken[],
  resolveArgs?: ResolveArgs
): {
  values: ArgValues<A>
  positionals: string[]
  rest: string[]
  error: AggregateError | undefined
  explicit: ArgExplicitlyProvided<A>
  /**
   * Only with {@link ResolveArgs.passthrough | passthrough}.
   */
  passthroughIndices?: number[]
}
export function resolveArgs<A extends Args>(
  args: A,
  tokens: ArgToken[],
  {
    shortGrouping = false,
    skipPositional = SKIP_POSITIONAL_DEFAULT,
    toKebab = false,
    passthrough = false
  }: ResolveArgs = {}
) {
  const skipPositionalIndex =
    typeof skipPositional === 'number'
      ? Math.max(skipPositional, SKIP_POSITIONAL_DEFAULT)
      : SKIP_POSITIONAL_DEFAULT

  // `Object.keys()` is only for speed: until it has listed the names of an object of the same shape,
  // V8 reads the entries by a slow call
  const argEntries = Object.keys(args).length > 0 ? Object.entries(args) : []

  // before resolving any argument, report the mistakes in the schema, whether or not the argument
  // is given
  const booleans: [string, ArgSchema][] = []
  for (let i = 0; i < argEntries.length; i++) {
    const entry = argEntries[i]
    const schema = entry[1]
    const type = schema.type
    if (type === 'boolean') {
      booleans.push(entry)
    } else if (type !== 'string' && type !== 'positional' && type !== 'number') {
      // an argument with a `parse` function is resolved by it, whatever its type, and an `enum` one
      // then needs no `choices`
      checkSchema(entry[0], schema, toKebab)
    }
  }
  // the long names of the boolean options, made once, and only when an option without a value has a
  // positional argument after it
  let booleanNames: string[] | undefined

  /**
   * analyze phase to resolve value
   * separate tokens into positionals and options, after that resolve values
   */

  const rest: string[] = []
  const positionals: string[] = []
  // with `passthrough` only: the index of each positional argument in `positionals`
  const positionalIndexes: number[] | undefined = passthrough ? [] : undefined
  // the options, in the order of the tokens
  const options: GivenOption[] = []

  let currentLongOption: GivenOption | undefined
  let currentShortOption: GivenOption | undefined
  // without shortGrouping, the names of the other letters of the current short option group
  let shortLetters: string | undefined

  function toShortValue(): string | undefined {
    const value = shortLetters
    shortLetters = undefined
    return value
  }

  function applyLongOptionValue(value?: string, valueIndex = -1): void {
    if (currentLongOption) {
      currentLongOption.value = value
      currentLongOption.valueIndex = valueIndex
      options.push(currentLongOption)
      currentLongOption = undefined
    }
  }

  function applyShortOptionValue(value?: string, valueIndex = -1): void {
    if (currentShortOption) {
      currentShortOption.value = value ?? toShortValue()
      currentShortOption.valueIndex = valueIndex
      options.push(currentShortOption)
      currentShortOption = undefined
    }
  }

  let terminated = false

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (token.kind === 'positional') {
      // after the option terminator, every argument goes to `rest`, even an empty one
      if (terminated) {
        rest.push(token.value!)
        continue
      }
      if (currentShortOption) {
        // without shortGrouping, the other letters of the group are already the value of its first option
        if (
          shortLetters === undefined &&
          !isBooleanShortOption(booleans, currentShortOption.name)
        ) {
          applyShortOptionValue(token.value, token.index)
          continue
        }
        applyShortOptionValue() // finalize without taking the positional as a value
      } else if (currentLongOption) {
        booleanNames ??= createBooleanNames(booleans, toKebab)
        if (!isBooleanLongOption(booleans, booleanNames, currentLongOption.name)) {
          applyLongOptionValue(token.value, token.index)
          continue
        }
        applyLongOptionValue() // finalize boolean without value
      }
      positionals.push(token.value!)
      if (positionalIndexes !== undefined) {
        positionalIndexes.push(token.index)
      }
    } else if (token.kind === 'option') {
      const rawName = token.rawName
      if (rawName) {
        // `--==` and `--=x=y` give a long option with an empty name, whose raw name is `--`
        if (rawName.startsWith('--')) {
          // check if previous long or short option is not resolved, before this one is added
          applyLongOptionValue()
          applyShortOptionValue()
          const option = createGivenOption(
            token,
            rawName,
            rawName.length > 2 ? LONG_FORM : OTHER_FORM
          )
          if (token.inlineValue) {
            option.value = token.value
            options.push(option)
          } else {
            currentLongOption = option
          }
        } else if (isShortOption(rawName)) {
          if (currentShortOption) {
            if (currentShortOption.index === token.index) {
              if (shortGrouping) {
                currentShortOption.value = token.value
                options.push(currentShortOption)
                currentShortOption = createGivenOption(token, rawName, SHORT_FORM)
              } else {
                shortLetters = (shortLetters ?? '') + (token.name ?? '')
              }
            } else {
              currentShortOption.value = toShortValue()
              options.push(currentShortOption)
              currentShortOption = createGivenOption(token, rawName, SHORT_FORM)
            }
            // check if previous long option is not resolved
            applyLongOptionValue()
          } else {
            currentShortOption = createGivenOption(token, rawName, SHORT_FORM)
            // check if previous long option is not resolved
            applyLongOptionValue()
          }
        }
      } else {
        // short option value
        if (currentShortOption && currentShortOption.index == token.index) {
          // without shortGrouping, the other letters of the group come before the value and are part of it
          const letters = toShortValue()
          currentShortOption.value =
            letters === undefined
              ? token.value
              : `${letters}${token.inlineValue ? '=' : ''}${token.value ?? ''}`
          currentShortOption.inlineValue = token.inlineValue
          options.push(currentShortOption)
          currentShortOption = undefined
        }
        // check if previous long option is not resolved
        applyLongOptionValue()
      }
    } else {
      if (token.kind === 'option-terminator') {
        terminated = true
      }
      // check if previous option is not resolved
      applyLongOptionValue()
      applyShortOptionValue()
    }
  }

  /**
   * check if the last long or short option is not resolved
   */

  applyLongOptionValue()
  applyShortOptionValue()

  /**
   * resolve values
   */

  const values = Object.create(null) as Record<string, unknown>
  const explicit = Object.create(null) as Record<string, boolean>
  const errors: Error[] = []
  // the positions in the schemas of the arguments that are given
  const givenSchemas: number[] = []
  let requiredPositionalsAfter: number[] | undefined

  // the position in `positionals` of the next one for the schema
  let position =
    skipPositionalIndex > SKIP_POSITIONAL_DEFAULT
      ? Math.min(Math.floor(skipPositionalIndex) + 1, positionals.length)
      : 0

  for (let i = 0; i < argEntries.length; i++) {
    const entry = argEntries[i]
    const rawArg = entry[0]
    const schema = entry[1]
    const arg = toKebab || schema.toKebab ? kebabnize(rawArg) : rawArg
    const type = schema.type
    let given = false

    if (type === 'positional') {
      const available = positionals.length - position
      if (schema.multiple) {
        let count = 0
        if (available > 0) {
          requiredPositionalsAfter ??= countRequiredPositionalsAfter(argEntries)
          count = Math.max(available - requiredPositionalsAfter[argEntries.length - 1 - i], 0)
        }
        if (count > 0) {
          const end = position + count
          if (typeof schema.parse === 'function') {
            const parsed: unknown[] = []
            for (; position < end; position++) {
              const value = parseSchemaValue(positionals[position], rawArg, arg, schema, errors)
              if (value !== INVALID) {
                parsed.push(value)
              }
            }
            values[rawArg] = parsed
          } else {
            values[rawArg] = positionals.slice(position, end)
            position = end
          }
          given = true
        } else if (schema.required) {
          errors.push(createRequireError(rawArg, arg, schema))
        } else if (hasDefault(schema)) {
          // no value is left for the argument, as for a single-value positional argument
          values[rawArg] = getDefaultValue(schema)
        }
      } else {
        const required = shouldRequireMissingSinglePositional(schema)
        if (available > 0 && !required) {
          requiredPositionalsAfter ??= countRequiredPositionalsAfter(argEntries)
          given = available > requiredPositionalsAfter[argEntries.length - 1 - i]
        } else {
          given = available > 0
        }
        if (given) {
          const value = positionals[position++]
          if (typeof schema.parse === 'function') {
            const parsed = parseSchemaValue(value, rawArg, arg, schema, errors)
            if (parsed !== INVALID) {
              values[rawArg] = parsed
            }
          } else {
            values[rawArg] = value
          }
        } else if (required) {
          errors.push(createRequireError(rawArg, arg, schema))
        } else if (hasDefault(schema)) {
          values[rawArg] = schema.default
        }
      }
      explicit[rawArg] = given
      if (given) {
        givenSchemas.push(i)
      }
      continue
    }

    if (schema.required && !isRequiredOptionGiven(options, arg, schema)) {
      errors.push(createRequireError(rawArg, arg, schema))
      explicit[rawArg] = false
      continue
    }

    // whether a value is resolved from the command line: what `parse` returns is the value, even
    // `undefined` or `null`, so the default is not used for it
    let resolved = false
    let value: unknown
    let short = options.length === 0 ? undefined : schema.short
    let negatable = type === 'boolean' && options.length > 0 && schema.negatable === true
    for (let j = 0; j < options.length; j++) {
      const option = options[j]
      if (
        option.form === LONG_FORM
          ? option.name !== arg && !(negatable && isNegatedName(option.name, arg))
          : option.form !== SHORT_FORM || option.name !== short
      ) {
        continue
      }
      // the option is given and the schema takes it, even if its value is rejected below
      option.matched = true
      given = true

      let parsed: unknown = INVALID
      if (schema.type !== 'boolean' && option.value === undefined) {
        // an option given without a value (not an empty one such as `--name=`) is a missing value,
        // also when it is required: the option itself was given
        errors.push(
          createMissingValueError(
            rawArg,
            arg,
            schema,
            findOptionLikeNextArgument(tokens, options, j, argEntries, toKebab)
          )
        )
      } else if (schema.required && schema.type !== 'boolean' && !option.value) {
        errors.push(createRequireError(rawArg, arg, schema))
      } else {
        parsed = parse(option, rawArg, arg, schema, errors)
        // a `parse` function may change the schema
        short = schema.short
        negatable = schema.type === 'boolean' && schema.negatable === true
      }
      if (parsed !== INVALID) {
        if (schema.multiple) {
          value ||= []
          ;(value as unknown[]).push(parsed)
        } else {
          value = parsed
        }
        resolved = true
      }
    }

    if (resolved) {
      values[rawArg] = value
    } else if (schema.default != null) {
      if (hasDefaultOutsideChoices(schema)) {
        // a mistake in the schema: report the default instead of using it
        errors.push(createDefaultChoiceError(rawArg, arg, schema))
      } else {
        values[rawArg] = getDefaultValue(schema)
      }
    }
    explicit[rawArg] = given
    if (given) {
      givenSchemas.push(i)
    }
  }

  // check for conflicts, with the schema as it is now, since a `parse` function may change it. The
  // names of the options as given, which the error shows, are found only for a conflict
  if (hasConflicts(argEntries, givenSchemas)) {
    errors.push(
      ...checkConflicts(
        args,
        explicit as ArgExplicitlyProvided<A>,
        toKebab,
        findActualInputNames(argEntries, options, toKebab)
      )
    )
  }

  const result = {
    values: values as ArgValues<A>,
    positionals,
    rest,
    error: errors.length > 0 ? new AggregateError(errors) : undefined,
    explicit: explicit as ArgExplicitlyProvided<A>
  }
  if (positionalIndexes === undefined) {
    return result
  }
  return {
    ...result,
    passthroughIndices: collectPassthroughIndices(
      tokens,
      options,
      positionalIndexes,
      // the positional arguments up to `skipPositional` are skipped even when the schema has no
      // positional argument
      position,
      rest.length
    )
  }
}

/**
 * Check a schema without a `parse` function, and throw when it has a mistake.
 *
 * @param rawArg - The argument key in the schema
 * @param schema - The argument schema
 * @param toKebab - Whether every option name is converted to kebab-case
 * @throws {TypeError} When a `custom` one has no `parse` function, or an `enum` one no `choices`
 * @throws {Error} When the type is not supported
 */
function checkSchema(rawArg: string, schema: ArgSchema, toKebab: boolean): void {
  if (
    typeof schema.parse === 'function' ||
    (schema.type === 'enum' && Array.isArray(schema.choices))
  ) {
    return
  }
  const option = toKebab || schema.toKebab ? kebabnize(rawArg) : rawArg
  if (schema.type === 'custom') {
    throw new TypeError(`argument '${option}' should have a 'parse' function`)
  }
  if (schema.type === 'enum') {
    throw new TypeError(`argument '${option}' should have a 'choices' array`)
  }
  throw new Error(`Unsupported argument type '${schema.type}' for option '${option}'`)
}

/**
 * Create the option of an option token, without its value.
 *
 * @param token - The option token
 * @param rawName - The raw name of the token
 * @param form - How the raw name is written
 * @returns The option.
 */
function createGivenOption(
  token: ArgToken,
  rawName: string,
  form: GivenOption['form']
): GivenOption {
  return {
    form,
    name: token.name,
    rawName,
    index: token.index,
    value: undefined,
    inlineValue: token.inlineValue,
    matched: false,
    valueIndex: -1
  }
}

/**
 * Check whether a name is the negated form of an option name: `no-` and the option name.
 *
 * @param name - The name to check
 * @param option - The option name used on the command line
 * @returns Whether the name is the negated form.
 */
function isNegatedName(name: string | undefined, option: string): boolean {
  return (
    name !== undefined &&
    name.length === option.length + 3 &&
    name.startsWith('no-') &&
    name.endsWith(option)
  )
}

/**
 * Check whether a required option is given.
 *
 * @param options - The options on the command line
 * @param arg - The option name used on the command line
 * @param schema - The argument schema
 * @returns Whether one of the options is the option of the schema.
 */
function isRequiredOptionGiven(options: GivenOption[], arg: string, schema: ArgSchema): boolean {
  const short = schema.short
  const negatable = schema.type === 'boolean' && schema.negatable === true
  for (let i = 0; i < options.length; i++) {
    const option = options[i]
    if (
      option.form === LONG_FORM
        ? option.name === arg || (negatable && isNegatedName(option.name, arg))
        : option.form === SHORT_FORM && !!short && option.name === short
    ) {
      return true
    }
  }
  return false
}

/**
 * Check whether a given argument has `conflicts`, as {@link checkConflicts} checks them. It reads
 * the schemas as they are now, since a `parse` function may change them.
 *
 * @param argEntries - The argument schemas
 * @param given - The positions in the schemas of the arguments that are given
 * @returns Whether `checkConflicts()` may find a conflict.
 */
function hasConflicts(argEntries: [string, ArgSchema][], given: number[]): boolean {
  for (let i = 0; i < given.length; i++) {
    if (argEntries[given[i]][1].conflicts) {
      return true
    }
  }
  return false
}

/**
 * Find the name as given of each option of the schema, such as `-v` or `--verbose`: the name of the
 * last option token that matches it, as `resolveArgs()` matches the tokens to read the values.
 *
 * @param argEntries - The argument schemas
 * @param options - The options on the command line
 * @param toKebab - Whether every option name is converted to kebab-case
 * @returns The names as given, by the keys of the schema.
 */
function findActualInputNames(
  argEntries: [string, ArgSchema][],
  options: GivenOption[],
  toKebab: boolean
): Map<string, string> {
  const names = new Map<string, string>()
  for (let i = 0; i < argEntries.length; i++) {
    const rawArg = argEntries[i][0]
    const schema = argEntries[i][1]
    if (schema.type === 'positional') {
      continue
    }
    const arg = toKebab || schema.toKebab ? kebabnize(rawArg) : rawArg
    for (let j = 0; j < options.length; j++) {
      const option = options[j]
      if (
        option.form === LONG_FORM
          ? option.name === arg || isNegatedOption(option, arg, schema)
          : option.form === SHORT_FORM && option.name === schema.short
      ) {
        names.set(rawArg, option.form === SHORT_FORM ? `-${option.name}` : option.rawName)
      }
    }
  }
  return names
}

/**
 * Make the long names of the boolean options.
 *
 * @param booleans - The entries of the boolean options of the schema
 * @param toKebab - Whether every option name is converted to kebab-case
 * @returns The names used on the command line, in the same order.
 */
function createBooleanNames(booleans: [string, ArgSchema][], toKebab: boolean): string[] {
  const names: string[] = []
  for (let i = 0; i < booleans.length; i++) {
    const rawArg = booleans[i][0]
    names.push(toKebab || booleans[i][1].toKebab ? kebabnize(rawArg) : rawArg)
  }
  return names
}

/**
 * Check whether a boolean option of the schema has a long name, or its negated form.
 *
 * @param booleans - The entries of the boolean options of the schema
 * @param names - The long names of these options
 * @param name - The name on the command line
 * @returns Whether it is the name of a boolean option.
 */
function isBooleanLongOption(
  booleans: [string, ArgSchema][],
  names: string[],
  name: string | undefined
): boolean {
  for (let i = 0; i < names.length; i++) {
    if (name === names[i]) {
      return true
    }
  }
  if (typeof name !== 'string' || !name.startsWith('no-')) {
    return false
  }
  for (let i = 0; i < names.length; i++) {
    if (isNegatedName(name, names[i]) && booleans[i][1].negatable === true) {
      return true
    }
  }
  return false
}

/**
 * Check whether a boolean option of the schema has a short name.
 *
 * @param booleans - The entries of the boolean options of the schema
 * @param name - The short name
 * @returns Whether it is the short name of a boolean option.
 */
function isBooleanShortOption(booleans: [string, ArgSchema][], name: string | undefined): boolean {
  for (let i = 0; i < booleans.length; i++) {
    if (booleans[i][1].short === name) {
      return true
    }
  }
  return false
}

/**
 * Collect the indexes of the arguments that the schema does not take, for `passthrough`.
 *
 * Each argument is marked by its index: an option that does not match the schema, with the argument
 * that it takes as its value; the positional arguments that the schema does not take; and the
 * arguments after `--`, which are the last tokens, one for each argument in `rest`. The options of
 * a short option group have the index of the group. The marked indexes are then read in order.
 *
 * @param tokens - The tokens given to `resolveArgs()`
 * @param options - The options on the command line
 * @param positionalIndexes - The indexes of the positional arguments before `--`, without the ones
 * taken as values
 * @param taken - How many of the positional arguments are skipped or taken by the schema, from the
 * first
 * @param restCount - How many arguments are after `--`
 * @returns The indexes, in ascending order, each once
 */
function collectPassthroughIndices(
  tokens: ArgToken[],
  options: GivenOption[],
  positionalIndexes: number[],
  taken: number,
  restCount: number
): number[] {
  // the tokens are in the order of the arguments, also when a caller leaves some of them out, so the
  // last one has the largest index
  const count = tokens.length === 0 ? 0 : tokens[tokens.length - 1].index + 1
  const given = new Uint8Array(count)
  for (let i = 0; i < options.length; i++) {
    const option = options[i]
    if (!option.matched) {
      given[option.index] = 1
      if (option.valueIndex !== -1) {
        given[option.valueIndex] = 1
      }
    }
  }
  for (let i = taken; i < positionalIndexes.length; i++) {
    given[positionalIndexes[i]] = 1
  }
  for (let i = tokens.length - restCount; i < tokens.length; i++) {
    given[tokens[i].index] = 1
  }
  const indices: number[] = []
  for (let i = 0; i < count; i++) {
    if (given[i] === 1) {
      indices.push(i)
    }
  }
  return indices
}

/**
 * Check whether an option token is the negated form (`--no-<option>`) of a negatable boolean option.
 *
 * The negated name is always `no-` followed by the full option name, so an option named
 * `no-cache` is negated only by `--no-no-cache`, and `--no-cache` is the option itself.
 *
 * @param token - The option token
 * @param option - The option name used on the command line (after `toKebab` conversion)
 * @param schema - The argument schema
 * @returns Whether the token negates the option.
 */
function isNegatedOption(token: GivenOption, option: string, schema: ArgSchema): boolean {
  return schema.type === 'boolean' && schema.negatable === true && isNegatedName(token.name, option)
}

/**
 * Resolve the value of an option token that matches the schema.
 *
 * A token of a non-boolean option always has a value here: `resolveArgs()` reports an option
 * given without a value before calling this function.
 *
 * @param token - The option token
 * @param rawArg - The argument key in the schema
 * @param option - The option name used on the command line
 * @param schema - The argument schema
 * @param errors - The errors, to add the validation error to
 * @returns The resolved value, or {@link INVALID}
 */
function parse(
  token: GivenOption,
  rawArg: string,
  option: string,
  schema: ArgSchema,
  errors: Error[]
): unknown {
  // `choices` limits the values given on the command line, whether or not `parse` changes them
  if (schema.type === 'enum' && schema.choices && !schema.choices.includes(token.value!)) {
    return invalid(errors, createChoiceError(rawArg, option, schema, token.value))
  }
  // When schema.parse is defined, use it directly (all types including boolean).
  if (typeof schema.parse === 'function') {
    if (schema.type === 'boolean') {
      // boolean is existence-based unless an explicit `=` value is given: pass the resolved
      // boolean as a string to parse
      const boolValue = resolveBooleanValue(token, rawArg, option, schema, errors)
      return boolValue === INVALID
        ? INVALID
        : parseSchemaValue(String(boolValue), rawArg, option, schema, errors)
    }
    return parseSchemaValue(token.value!, rawArg, option, schema, errors)
  }
  switch (schema.type) {
    case 'string': {
      return typeof token.value === 'string'
        ? token.value
        : invalid(errors, createTypeError(rawArg, option, schema, token.value))
    }
    case 'boolean': {
      return resolveBooleanValue(token, rawArg, option, schema, errors)
    }
    case 'number': {
      // `resolveArgs()` reports an option without a value before calling `parse()`, so the
      // `typeof` check only narrows the type
      if (typeof token.value !== 'string' || !isNumeric(token.value)) {
        return invalid(errors, createTypeError(rawArg, option, schema, token.value))
      }
      return +token.value
    }
    case 'enum': {
      return token.value
    }
    case 'custom': {
      // When schema.parse is defined, it's handled by the priority check above. Without it,
      // `resolveArgs()` throws before resolving any argument, so this is only a guard.
      throw new TypeError(`argument '${option}' should have a 'parse' function`)
    }
    default: {
      // `resolveArgs()` throws for an unsupported type without `parse` before resolving any
      // argument, so this is only a guard
      throw new Error(`Unsupported argument type '${schema.type}' for option '${option}'`)
    }
  }
}

/**
 * Resolve the value of a boolean option token.
 *
 * `--flag` is `true` and `--no-flag` is `false`. An explicit inline value (`--flag=true`,
 * `--flag=false`, `-f=false`) is read instead; any other inline value is a type error.
 * The negated form does not take a value, so `--no-flag=<value>` is an error.
 *
 * @param token - The option token
 * @param rawArg - The argument key in the schema
 * @param option - The option name used on the command line
 * @param schema - The argument schema
 * @param errors - The errors, to add the validation error to
 * @returns The resolved boolean, or {@link INVALID}
 */
function resolveBooleanValue(
  token: GivenOption,
  rawArg: string,
  option: string,
  schema: ArgSchema,
  errors: Error[]
): boolean | typeof INVALID {
  const negated = isNegatedOption(token, option, schema)
  if (!token.inlineValue) {
    return !negated
  }
  if (negated) {
    return invalid(errors, createUnexpectedValueError(rawArg, option, schema, token))
  }
  if (token.value !== 'true' && token.value !== 'false') {
    return invalid(errors, createTypeError(rawArg, option, schema, token.value))
  }
  return token.value === 'true'
}

function parseSchemaValue(
  value: string,
  rawArg: string,
  option: string,
  schema: ArgSchema,
  errors: Error[]
): unknown {
  try {
    return schema.parse!(value)
  } catch (error) {
    return invalid(errors, createCustomParseError(error, rawArg, option, schema, value))
  }
}

/**
 * Add a validation error.
 *
 * @param errors - The errors to add it to
 * @param error - The validation error
 * @returns What a function that reads a value returns when it is not valid.
 */
function invalid(errors: Error[], error: Error): typeof INVALID {
  errors.push(error)
  return INVALID
}

function createRequireError(rawArg: string, option: string, schema: ArgSchema): ArgResolveError {
  const message =
    schema.type === 'positional'
      ? `Positional argument '${option}' is required`
      : `Option ${createOptionDisplayName(option, schema)} is required`
  return new ArgResolveError(message, option, 'required', schema, {
    code:
      schema.type === 'positional'
        ? ArgsValidationErrorKeys.requiredPositional
        : ArgsValidationErrorKeys.requiredOption,
    values:
      schema.type === 'positional'
        ? { displayName: createArgumentDisplayName(option, schema), name: rawArg }
        : { displayName: createOptionDisplayName(option, schema), name: rawArg }
  })
}

function hasDefault(schema: ArgSchema): boolean {
  return schema.default != null
}

/**
 * Get the value that the default of an argument gives.
 *
 * The value of a `multiple` argument is an array, so its default becomes the only element of an
 * array. A default that is an array already, which only untyped code can give, is used as is.
 *
 * @param schema - The argument schema
 * @returns The value that the default gives
 */
function getDefaultValue(schema: ArgSchema): unknown {
  const value = schema.default
  return schema.multiple && !Array.isArray(value) ? [value] : value
}

/**
 * Check whether the default of an `enum` option is not one of its `choices`.
 *
 * The default does not go through `parse`, so with a `parse` function of your own, or a `map()`
 * transform, it is a value that the function returns, which need not be one of the choices, and it
 * is not checked. The `parse` function of `choice()` returns the value as is, so its default is
 * checked: among the schemas that the combinators make, it is the only `enum` schema whose `parse`
 * has the {@link PURE_PARSE} brand. An `enum` schema written by hand with another branded `parse`
 * would be checked too.
 *
 * Only a string, number or boolean default, as the type of `default` allows, is checked against an
 * array of choices. Anything else, which only untyped code can give, is used as before.
 *
 * @param schema - The argument schema
 * @returns Whether the default is not one of the choices
 */
function hasDefaultOutsideChoices(schema: ArgSchema): boolean {
  const defaultType = typeof schema.default
  if (
    schema.type !== 'enum' ||
    !Array.isArray(schema.choices) ||
    (defaultType !== 'string' && defaultType !== 'number' && defaultType !== 'boolean') ||
    (schema.choices as readonly unknown[]).includes(schema.default)
  ) {
    return false
  }
  const { parse } = schema
  if (typeof parse !== 'function') {
    return true
  }
  try {
    return hasPureParseBrand(parse)
  } catch {
    return false
  }
}

function shouldRequireMissingSinglePositional(schema: ArgSchema): boolean {
  if (schema.required === true) {
    return true
  }
  if (schema.required === false) {
    return false
  }
  return !hasDefault(schema)
}

function getRequiredPositionalInputCount(schema: ArgSchema): number {
  if (schema.type !== 'positional') {
    return 0
  }
  if (schema.multiple) {
    return schema.required === true ? 1 : 0
  }
  return shouldRequireMissingSinglePositional(schema) ? 1 : 0
}

/**
 * Count the positional arguments that are required after each argument, from the last argument.
 *
 * An option has no count, also when a `parse` function makes it a positional argument later.
 *
 * @param argEntries - The argument schemas
 * @returns The counts, in the reverse order of the schemas.
 */
function countRequiredPositionalsAfter(argEntries: [string, ArgSchema][]): number[] {
  const counts: number[] = []
  let count = 0
  for (let i = argEntries.length - 1; i >= 0; i--) {
    const schema = argEntries[i][1]
    counts.push(schema.type === 'positional' ? count : 0)
    count += getRequiredPositionalInputCount(schema)
  }
  return counts
}

/**
 * An error type for {@link ArgResolveError}.
 */
export type ArgResolveErrorType = 'type' | 'required' | 'conflict'

/**
 * An error that occurs when resolving arguments.
 *
 * It is not thrown: when an argument is not valid, {@link resolveArgs} returns it in the `errors`
 * of the `AggregateError` in `error`, and so does `parse()`.
 */
export class ArgResolveError extends ArgsValidationError {
  /**
   * The name of the argument on the command line, without the leading dashes: the schema key, in
   * kebab-case with `toKebab`, such as `input-file` for `inputFile`, whether the option is given in
   * the long form, as a short option or in the negated form. For a conflict, it is the name of the
   * argument whose `conflicts` names the other one (the first in the schema when both name each
   * other). `values.name` has the schema key.
   */
  override name: string
  schema: ArgSchema
  type: ArgResolveErrorType
  /**
   * Create an `ArgResolveError` instance.
   *
   * @param message - the error message
   * @param name - the name of the argument on the command line, in kebab-case with `toKebab`
   * @param type - the type of the error: 'type', 'required', or 'conflict'
   * @param schema - the argument schema that caused the error
   * @param options - structured validation metadata
   */
  constructor(
    message: string,
    name: string,
    type: ArgResolveErrorType,
    schema: ArgSchema,
    options: {
      code?: ArgsValidationErrorCode
      values?: Record<string, unknown>
      cause?: unknown
    } = {}
  ) {
    super(message, options)
    this.name = name
    this.type = type
    this.schema = schema
  }
}

function isNumeric(str: string): boolean {
  // @ts-ignore
  return str.trim() !== '' && !isNaN(str)
}

function createTypeError(
  rawArg: string,
  option: string,
  schema: ArgSchema,
  actual: unknown,
  expected: string = schema.type
): ArgResolveError {
  return new ArgResolveError(
    `Invalid value for ${createOptionDisplayName(option, schema)}: expected ${expected}`,
    option,
    'type',
    schema,
    {
      code: ArgsValidationErrorKeys.invalidType,
      values: {
        displayName: createOptionDisplayName(option, schema),
        name: rawArg,
        expected,
        ...(actual != null ? { actual } : {})
      }
    }
  )
}

/**
 * Create the error for an option that is given without a value.
 *
 * `expected` names what the option takes: its type, or for a `custom` type its `metavar` (for
 * example `'integer'` for the `integer()` combinator). An `enum` also gets its choices. When the
 * argument after the option may be a value that starts with `-`, and the option may take it (see
 * `acceptsSuggestedValue()`), the error suggests the long form with `=`, which passes such a value in
 * every mode of the tokenizer.
 *
 * @param rawArg - The argument key in the schema
 * @param option - The option name used on the command line
 * @param schema - The argument schema
 * @param next - The argument after the option, when it may be a value that starts with `-`
 * @returns The validation error
 */
function createMissingValueError(
  rawArg: string,
  option: string,
  schema: ArgSchema,
  next: string | undefined
): ArgResolveError {
  const displayName = createOptionDisplayName(option, schema)
  const suggestion =
    next === undefined || !acceptsSuggestedValue(schema, next) ? undefined : `--${option}=${next}`
  const hint =
    suggestion === undefined ? '' : ` (to pass '${next}' as its value, write '${suggestion}')`
  const choices = schema.choices ?? []
  return new ArgResolveError(
    `Option ${displayName} requires a value${hint}`,
    option,
    'type',
    schema,
    {
      code: ArgsValidationErrorKeys.missingValue,
      values: {
        displayName,
        name: rawArg,
        expected: schema.type === 'custom' ? (schema.metavar ?? schema.type) : schema.type,
        ...(schema.type === 'enum'
          ? { choices: formatChoices(choices), choiceValues: [...choices] }
          : {}),
        ...(suggestion === undefined ? {} : { next, suggestion })
      }
    }
  )
}

/**
 * Find the argument right after an option that is given without a value, when it may be a value
 * that starts with `-`.
 *
 * The option must end its own argument (with `shortGrouping`, `-pv` gives `-p` no value because of
 * `-v`), and the next argument must be read as options that are not all defined, such as `-5` or
 * `--foo`. Without `shortGrouping`, a group is read as its first option, which takes the other
 * letters as its value, so `-p5` is defined when `-p` is. The argument is rebuilt from its tokens.
 * Without `allowCompatible`, a short option written with a value, such as `-x=1`, `-x=` or `-x-1`,
 * has a value, and is not suggested.
 *
 * @param tokens - The tokens given to `resolveArgs()`
 * @param options - The options on the command line
 * @param position - The position of the option given without a value in `options`
 * @param argEntries - The argument schemas
 * @param toKebab - Whether every option name is converted to kebab-case
 * @returns The next argument rebuilt from its tokens, or `undefined` when there is nothing to
 * suggest
 */
function findOptionLikeNextArgument(
  tokens: ArgToken[],
  options: GivenOption[],
  position: number,
  argEntries: [string, ArgSchema][],
  toKebab: boolean
): string | undefined {
  const token = options[position]
  // the option must end its argument: no later option token may come from the same argument
  for (let i = position + 1; i < options.length; i++) {
    if (options[i].index === token.index) {
      return undefined
    }
  }
  const nextArg = tokens.filter(t => t.index === token.index + 1)
  if (nextArg.length === 0 || nextArg.some(t => t.kind !== 'option' || t.rawName == null)) {
    return undefined
  }
  let text: string
  let known: boolean
  if (nextArg.length === 1 && nextArg[0].rawName!.startsWith('--')) {
    const [option] = nextArg
    text = option.inlineValue ? `${option.rawName}=${option.value}` : option.rawName!
    known = createKnownOptionNames(argEntries, toKebab).long.has(option.name!)
  } else if (
    // tokens from `parseArgs()` never put a value on a short option, but other tokens may
    nextArg.every(t => isShortOption(t.rawName!) && t.value === undefined)
  ) {
    text = `-${nextArg.map(t => t.name).join('')}`
    const { short } = createKnownOptionNames(argEntries, toKebab)
    // the options that the next argument is read as: each letter with shortGrouping, and without it
    // only the first letter, which takes the other letters as its value
    known = options.every(t => t.index !== token.index + 1 || short.has(t.name!))
  } else {
    return undefined
  }
  return known ? undefined : text
}

/**
 * Collect the names of the defined options: the long names, with the negated form of negatable
 * booleans, and the short names.
 *
 * @param argEntries - The argument schemas
 * @param toKebab - Whether every option name is converted to kebab-case
 * @returns The long and short option names
 */
function createKnownOptionNames(
  argEntries: [string, ArgSchema][],
  toKebab: boolean
): { long: Set<string>; short: Set<string> } {
  const long = new Set<string>()
  const short = new Set<string>()
  for (let i = 0; i < argEntries.length; i++) {
    const rawArg = argEntries[i][0]
    const schema = argEntries[i][1]
    if (schema.type === 'positional') {
      continue
    }
    const name = toKebab || schema.toKebab ? kebabnize(rawArg) : rawArg
    long.add(name)
    if (schema.type === 'boolean' && schema.negatable === true) {
      long.add(`no-${name}`)
    }
    if (schema.short) {
      short.add(schema.short)
    }
  }
  return { long, short }
}

/**
 * Check whether the argument after an option given without a value may be suggested as its value.
 *
 * The value of a `number` option must be numeric, as the error expects a number, and the value of
 * an `enum` option with `choices` must be one of them, which is checked before any `parse`
 * function. A `parse` function with its own {@link PURE_PARSE} brand is then called with the
 * value, which must not throw. Any other `parse` function may have side effects, so it is not
 * called: a `number` option or an `enum` option with `choices` is then checked only as above, and
 * any other option is not suggested.
 *
 * @param schema - The argument schema
 * @param value - The argument after the option
 * @returns Whether the value may be suggested
 */
function acceptsSuggestedValue(schema: ArgSchema, value: string): boolean {
  if (schema.type === 'number' && !isNumeric(value)) {
    return false
  }
  if (schema.type === 'enum' && schema.choices && !schema.choices.includes(value)) {
    return false
  }
  const { parse } = schema
  if (typeof parse !== 'function') {
    return true
  }
  try {
    // read the brand in `try`, as a proxy may throw
    if (!hasPureParseBrand(parse)) {
      return schema.type === 'number' || (schema.type === 'enum' && schema.choices !== undefined)
    }
    parse(value)
    return true
  } catch {
    return false
  }
}

/**
 * Check whether a `parse` function has its own {@link PURE_PARSE} brand.
 *
 * Only an own brand counts, as for `isArgsValidationError()`. Reading it may throw, for example for
 * a revoked proxy, so call this function in `try`.
 *
 * @param parse - The `parse` function of a schema
 * @returns Whether the function has no side effects
 */
function hasPureParseBrand(parse: (value: string) => unknown): boolean {
  return (
    Object.hasOwn(parse, PURE_PARSE) && (parse as { [PURE_PARSE]?: unknown })[PURE_PARSE] === true
  )
}

function createUnexpectedValueError(
  rawArg: string,
  option: string,
  schema: ArgSchema,
  token: GivenOption
): ArgResolveError {
  const rawName = token.rawName!
  const displayName = `'${rawName}'`
  return new ArgResolveError(
    `Option ${displayName} does not take a value`,
    option,
    'type',
    schema,
    {
      code: ArgsValidationErrorKeys.unexpectedValue,
      values: {
        displayName,
        name: rawArg,
        rawName,
        ...(token.value != null ? { actual: token.value } : {})
      }
    }
  )
}

function createChoiceError(
  rawArg: string,
  option: string,
  schema: ArgSchema,
  actual: unknown
): ArgResolveError {
  const choices = schema.choices ?? []
  return new ArgResolveError(
    `Invalid value for ${createOptionDisplayName(option, schema)}: expected one of ${formatChoices(choices)}`,
    option,
    'type',
    schema,
    {
      code: ArgsValidationErrorKeys.invalidChoice,
      values: {
        displayName: createOptionDisplayName(option, schema),
        name: rawArg,
        expected: schema.type,
        choices: formatChoices(choices),
        choiceValues: [...choices],
        ...(actual != null ? { actual } : {})
      }
    }
  )
}

/**
 * Create the error for the default of an `enum` option that is not one of its `choices`.
 *
 * Its `values` have the same keys as those of `err:arg:invalid-choice`, with the default as
 * `actual`.
 *
 * @param rawArg - The argument key in the schema
 * @param option - The option name used on the command line
 * @param schema - The argument schema
 * @returns The error
 */
function createDefaultChoiceError(
  rawArg: string,
  option: string,
  schema: ArgSchema
): ArgResolveError {
  const choices = schema.choices ?? []
  const displayName = createOptionDisplayName(option, schema)
  // a string in quotes, as `formatChoices()` shows the choices; a number or boolean as is
  const actual =
    typeof schema.default === 'string' ? JSON.stringify(schema.default) : String(schema.default)
  return new ArgResolveError(
    `Invalid default for ${displayName}: ${actual} is not one of ${formatChoices(choices)}`,
    option,
    'type',
    schema,
    {
      code: ArgsValidationErrorKeys.invalidDefault,
      values: {
        displayName,
        name: rawArg,
        expected: schema.type,
        choices: formatChoices(choices),
        choiceValues: [...choices],
        actual: schema.default
      }
    }
  )
}

function createCustomParseError(
  error: unknown,
  rawArg: string,
  option: string,
  schema: ArgSchema,
  value: string
): Error {
  const reused = reuseValidationError(error, rawArg, option, schema, value)
  if (reused) {
    return reused
  }

  const reason = getErrorReason(error)
  const displayName = createArgumentDisplayName(option, schema)
  return new ArgsValidationError(`Invalid value for ${displayName}: ${reason}`, {
    code: ArgsValidationErrorKeys.customParse,
    values: {
      displayName,
      name: rawArg,
      reason
    },
    cause: error
  })
}

/**
 * Reuse an {@link ArgsValidationError} thrown from a custom `parse` function, filling in missing values.
 *
 * An error with no `displayName` in its `values`, such as one thrown by the combinators, gets the
 * argument before its message, as a custom parse error does:
 * `Invalid value for '--port': Expected an integer, got 'abc'`. An error that names its argument keeps
 * its message.
 *
 * @param error - The value thrown from `parse`
 * @param rawArg - The argument key in the schema
 * @param option - The option name used on the command line
 * @param schema - The argument schema
 * @param value - The raw input value
 * @returns The same error when it can be reused, otherwise `undefined` so the caller wraps it.
 * Inspecting or updating the thrown value can throw, for example when its `values` object is frozen
 * or an accessor throws; such values are not reused, so a custom `parse` cannot make `resolveArgs` throw this way.
 */
function reuseValidationError(
  error: unknown,
  rawArg: string,
  option: string,
  schema: ArgSchema,
  value: string
): ArgsValidationError | undefined {
  try {
    if (isArgsValidationError(error)) {
      augmentValidationError(error, rawArg, option, schema, value)
      return error
    }
  } catch {
    // fall back to wrapping the thrown value as a custom parse error
  }
  return undefined
}

function augmentValidationError(
  error: ArgsValidationError,
  rawArg: string,
  option: string,
  schema: ArgSchema,
  value: string
): void {
  const values = error.values
  // An error that does not name its argument, such as one of the combinators, has a message that
  // only speaks of the value (`Expected an integer, got 'abc'`). It gets the argument before its
  // message, as a custom parse error does. An error that names its argument keeps its own message.
  const named = values.displayName != null
  values.name ??= rawArg
  values.displayName ??= createArgumentDisplayName(option, schema)

  if (
    (error.code === ArgsValidationErrorKeys.invalidType ||
      error.code === ArgsValidationErrorKeys.invalidChoice) &&
    values.actual == null
  ) {
    values.actual = value
  }

  if (!named) {
    try {
      error.message = `Invalid value for ${String(values.displayName)}: ${error.message}`
    } catch {
      // a frozen error keeps its message, and is still reused with its code and values
    }
  }
}

function getErrorReason(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function createArgumentDisplayName(option: string, schema: ArgSchema): string {
  return schema.type === 'positional' ? `'${option}'` : createOptionDisplayName(option, schema)
}

function createOptionDisplayName(option: string, schema: ArgSchema): string {
  return `'--${option}'${schema.short ? ` or '-${schema.short}'` : ''}`
}

/**
 * Create the error for two arguments that conflict.
 *
 * An option is shown as it was written, such as `'-p'` or `'--no-color'`, and a positional argument
 * by its name, such as `'file'`, as in the message. The message names first the argument whose
 * `conflicts` names the other one.
 *
 * @param rawArg - The argument key of the argument whose `conflicts` names the other one
 * @param option - The name of that argument used on the command line
 * @param schema - The argument schema of that argument
 * @param actualName - That option as it was written, or the name of that positional argument
 * @param conflictingArg - The argument key of the other argument
 * @param conflictingActualName - The other option as it was written, or the name of the other
 * positional argument
 * @returns The validation error
 */
function createConflictError(
  rawArg: string,
  option: string,
  schema: ArgSchema,
  actualName: string,
  conflictingArg: string,
  conflictingActualName: string
): ArgResolveError {
  const displayName = `'${actualName}'`
  const conflictDisplayName = `'${conflictingActualName}'`
  return new ArgResolveError(
    `${displayName} conflicts with ${conflictDisplayName}`,
    option,
    'conflict',
    schema,
    {
      code: ArgsValidationErrorKeys.conflict,
      values: { displayName, name: rawArg, conflictDisplayName, conflictName: conflictingArg }
    }
  )
}

function checkConflicts<A extends Args>(
  args: A,
  explicit: ArgExplicitlyProvided<A>,
  toKebab: boolean,
  actualInputNames: Map<string, string>
): ArgResolveError[] {
  for (const rawArg in args) {
    const schema = args[rawArg]

    if (!explicit[rawArg]) {
      continue
    }
    if (!schema.conflicts) {
      continue
    }

    const conflicts = Array.isArray(schema.conflicts) ? schema.conflicts : [schema.conflicts]

    for (let i = 0; i < conflicts.length; i++) {
      const conflictingArg = conflicts[i]
      if (!explicit[conflictingArg]) {
        continue
      }

      // an option is shown as it was written, falling back to the long form, and a positional
      // argument by its name, as in its other errors
      const arg = toKebab || schema.toKebab ? kebabnize(rawArg) : rawArg
      const conflictingArgKebab =
        toKebab || args[conflictingArg]?.toKebab ? kebabnize(conflictingArg) : conflictingArg

      const optionActualName =
        schema.type === 'positional' ? arg : actualInputNames.get(rawArg) || `--${arg}`
      const conflictingActualName =
        args[conflictingArg]?.type === 'positional'
          ? conflictingArgKebab
          : actualInputNames.get(conflictingArg) || `--${conflictingArgKebab}`

      return [
        createConflictError(
          rawArg,
          arg,
          schema,
          optionActualName,
          conflictingArg,
          conflictingActualName
        )
      ]
    }
  }

  return []
}
