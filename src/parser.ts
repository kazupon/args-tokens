/**
 * Entry point of argument parser.
 *
 * @module
 */

/**
 * forked from `nodejs/node` (`pkgjs/parseargs`)
 * repository url: https://github.com/nodejs/node (https://github.com/pkgjs/parseargs)
 * code url: https://github.com/nodejs/node/blob/main/lib/internal/util/parse_args/parse_args.js
 *
 * @author kazuya kawaguchi (a.k.a. kazupon)
 * @license MIT
 */

/**
 * Argument token Kind.
 *
 * - `option`: option token, support short option (e.g. `-x`) and long option (e.g. `--foo`)
 * - `option-terminator`: option terminator (`--`) token, see guideline 10 in https://pubs.opengroup.org/onlinepubs/9699919799/basedefs/V1_chap12.html
 * - `positional`: positional token
 */
type ArgTokenKind = 'option' | 'option-terminator' | 'positional'

/**
 * Argument token.
 */
export interface ArgToken {
  /**
   * Argument token kind.
   */
  kind: ArgTokenKind
  /**
   * Argument token index, e.g `--foo bar` => `--foo` index is 0, `bar` index is 1.
   */
  index: number
  /**
   * Option name, e.g. `--foo` => `foo`, `-x` => `x`.
   */
  name?: string
  /**
   * Raw option name, e.g. `--foo` => `--foo`, `-x` => `-x`.
   */
  rawName?: string
  /**
   * Option value, e.g. `--foo=bar` => `bar`. The value of a short option, such as `bar` of
   * `-x=bar`, `-1` of `-x=-1` or `-x-1`, and `''` of `-x=`, is in a token of its own after the
   * option, which has no `name` and `rawName`.
   * If the `allowCompatible` option is `true`, short option value will be same as Node.js `parseArgs` behavior.
   */
  value?: string | undefined
  /**
   * Inline value, e.g. `--foo=bar` => `true`, `-x=bar` => `true`, `-x-1` => `false`, since no `=`
   * is written. Unlike Node.js `parseArgs`, `false` does not mean that the value is the next
   * argument: the value token of `-x-1` has the `index` of that argument.
   */
  inlineValue?: boolean | undefined
}

const HYPHEN_CHAR = '-'
const HYPHEN_CODE = HYPHEN_CHAR.codePointAt(0)!
const EQUAL_CHAR = '='
const EQUAL_CODE = EQUAL_CHAR.codePointAt(0)!

const ARRAY_ITERATOR = Array.prototype[Symbol.iterator]
const SHORT_OPTION_PREFIX = HYPHEN_CHAR
const LONG_OPTION_PREFIX = '--'
// what comes after the first digit is not checked, as in `-7d` and `-33.86,151.21`
const NEGATIVE_NUMBER_START = /^-\.?\d/

/**
 * Parser Options.
 */
export interface ParserOptions {
  /**
   * [Node.js parseArgs](https://nodejs.org/api/util.html#parseargs-tokens) tokens compatible mode.
   *
   * @default false
   */
  allowCompatible?: boolean
  /**
   * Whether to read an argument that starts with a negative number as a positional argument, not as
   * short options.
   *
   * An argument starts with a negative number when a digit, or a `.` and a digit, comes after its
   * `-`, whatever follows: `-15`, `-.5`, `-7d` and `-33.86,151.21`. An option that takes a value
   * takes it, as any other positional argument after the option: `--port -5` gives `--port` the
   * value `-5`.
   *
   * A short option whose name is a digit cannot be given with it: `-1` is a positional argument,
   * even when the schema has an option with `short: '1'`. A digit after another letter is read as
   * without it, such as `-p5` and `-p-5`.
   *
   * @default false
   */
  allowNegativeNumbers?: boolean
}

/**
 * Parse command line arguments.
 *
 * @param args - command line arguments
 * @param options - parse options, about details see {@link ParserOptions}
 * @returns Argument tokens.
 *
 * @example
 * ```js
 * import { parseArgs } from 'args-tokens' // for Node.js and Bun
 * // import { parseArgs } from 'jsr:@kazupon/args-tokens' // for Deno
 *
 * const tokens = parseArgs(['--foo', 'bar', '-x', '--bar=baz'])
 * // do something with using tokens
 * // ...
 * console.log('tokens:', tokens)
 * ```
 */
export function parseArgs(args: string[], options: ParserOptions = {}): ArgToken[] {
  const { allowCompatible = false, allowNegativeNumbers = false } = options

  const tokens: ArgToken[] = []
  // an array with an iterator of its own, or a value that is not an array, gives what its iterator
  // gives, as when the arguments were copied with a spread
  const list =
    Array.isArray(args) && args[Symbol.iterator] === ARRAY_ITERATOR
      ? args
      : [...(args as Iterable<string>)]
  let index = -1

  for (let next = 0; next < list.length; next++) {
    const arg = list[next]
    if (arg == undefined) {
      break
    }
    index++

    // the first two characters tell what an argument is, so each one is read once
    const length = arg.length
    if (arg.codePointAt(0) !== HYPHEN_CODE || length < 2) {
      tokens.push({ kind: 'positional', index, value: arg })
      continue
    }

    if (arg.codePointAt(1) !== HYPHEN_CODE) {
      if (allowNegativeNumbers && NEGATIVE_NUMBER_START.test(arg)) {
        tokens.push({ kind: 'positional', index, value: arg })
        continue
      }
      if (length === 2) {
        // e.g. `-a`
        tokens.push({
          kind: 'option',
          name: arg.charAt(1),
          rawName: arg,
          index,
          value: undefined,
          inlineValue: undefined
        })
        continue
      }
      // a short option group, e.g. `-abc` => `-a -b -c`, `-f=bar` => `-f bar`
      for (let i = 1; i < length; i++) {
        const code = arg.charCodeAt(i)
        if (code === HYPHEN_CODE) {
          if (allowCompatible) {
            // as `node:util` does, `-` in a group is read as `--`: the other letters of the group
            // and the arguments after it are positional
            tokens.push({ kind: 'option-terminator', index })
            for (let j = i + 1; j < length; j++) {
              tokens.push({
                kind: 'positional',
                index: ++index,
                value: `${SHORT_OPTION_PREFIX}${arg.charAt(j)}`
              })
            }
            pushPositionals(tokens, list, next + 1, index)
            return tokens
          }
          // a `-` does not end the options: the rest of the group, `-` included, is the value of
          // the option before it, written without `=`
          tokens.push({ kind: 'option', index, value: arg.slice(i), inlineValue: false })
          break
        }
        // a `=` starts the value only after an option: at the start of the group, no option can take
        // the value, so it is an option name, as `-=` alone is. An empty value after `=` is a value
        if (code === EQUAL_CODE && i > 1 && !allowCompatible) {
          tokens.push({ kind: 'option', index, value: arg.slice(i + 1), inlineValue: true })
          break
        }
        const name = arg.charAt(i)
        tokens.push({
          kind: 'option',
          name,
          rawName: `${SHORT_OPTION_PREFIX}${name}`,
          index,
          value: undefined,
          inlineValue: undefined
        })
      }
      continue
    }

    // check if `arg` is an options terminator.
    // guideline 10 in https://pubs.opengroup.org/onlinepubs/9699919799/basedefs/V1_chap12.html
    if (length === 2) {
      tokens.push({ kind: 'option-terminator', index })
      pushPositionals(tokens, list, next + 1, index)
      return tokens
    }

    // a `=` right after `--` is in the name of an option without a value, such as `--=x`
    if (!arg.includes(EQUAL_CHAR, 3)) {
      // e.g. `--foo`
      tokens.push({
        kind: 'option',
        name: arg.slice(2),
        rawName: arg,
        index,
        value: undefined,
        inlineValue: undefined
      })
      continue
    }

    // e.g. `--foo=bar`
    const equalIndex = arg.indexOf(EQUAL_CHAR)
    const longOption = arg.slice(2, equalIndex)
    tokens.push({
      kind: 'option',
      name: longOption,
      rawName: `${LONG_OPTION_PREFIX}${longOption}`,
      index,
      value: arg.slice(equalIndex + 1),
      inlineValue: true
    })
  }

  return tokens
}

/**
 * Add the arguments after an option terminator, which are all positional.
 *
 * @param tokens - The tokens to add them to
 * @param list - The arguments
 * @param next - The position of the first argument after the option terminator
 * @param index - The index of the last token
 */
function pushPositionals(tokens: ArgToken[], list: string[], next: number, index: number): void {
  for (let i = next; i < list.length; i++) {
    tokens.push({ kind: 'positional', index: ++index, value: list[i] })
  }
}

/**
 * Check if `arg` is a short option (e.g. `-f`).
 *
 * @param arg - An argument to check
 * @returns Whether `arg` is a short option.
 */
export function isShortOption(arg: string): boolean {
  return (
    arg.length === 2 && arg.codePointAt(0) === HYPHEN_CODE && arg.codePointAt(1) !== HYPHEN_CODE
  )
}

/**
 * Check if `arg` starts with the long option prefix `--` and has more after it, such as `--foo`.
 * The option terminator `--` alone does not.
 *
 * @param arg - An argument to check
 * @returns Whether `arg` has the long option prefix and more after it.
 */
export function hasLongOptionPrefix(arg: string): boolean {
  return arg.startsWith(LONG_OPTION_PREFIX) && arg.length > 2
}
