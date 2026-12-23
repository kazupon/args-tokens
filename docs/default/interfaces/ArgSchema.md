# Interface: ArgSchema

An argument schema definition for command-line argument parsing.

This schema is similar to the schema of Node.js `util.parseArgs` but with extended features:

- Additional `required`, `description`, `hidden`, and `deprecated` properties
- Extended `type` support: 'string', 'boolean', 'number', 'enum', 'positional', 'custom'
- Simplified `default` property (single type, not union types)

## Signature

```ts
export interface ArgSchema
```

## Examples

Basic string argument:

```ts
const schema: ArgSchema = {
  type: 'string',
  description: 'Server hostname',
  default: 'localhost'
}
```

Required number argument with alias:

```ts
const schema: ArgSchema = {
  type: 'number',
  short: 'p',
  description: 'Port number to listen on',
  required: true
}
```

Enum argument with choices:

```ts
const schema: ArgSchema = {
  type: 'enum',
  choices: ['info', 'warn', 'error'],
  description: 'Logging level',
  default: 'info'
}
```

## Properties

| Name                       | Type                                                                      | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `choices` _(optional)_     | `string[] \| readonly string[]`                                           | Array of allowed string values for enum-type arguments. Required when `type: 'enum'`, unless the argument has a `parse` function: if `choices` is missing or not an array, [resolveArgs](/docs/default/functions/resolveArgs.md) and `parse()` throw a `TypeError`, whether or not the argument is given. With a `parse` function and no `choices`, the value is passed to the function as for a `string` argument with a `parse` function. The argument value must be one of these choices, otherwise the error is an `ArgResolveError` with type 'type' and the code `err:arg:invalid-choice` ([ArgsValidationErrorKeys](/docs/default/variables/ArgsValidationErrorKeys.md).invalidChoice). The value is checked before `parse` is called, so a `parse` function receives only one of these choices and can change it, for example to upper case. Supports both mutable arrays and readonly arrays for type safety.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `conflicts` _(optional)_   | `string \| string[]`                                                      | Names of other arguments that conflict with this argument. When this argument is used together with any of the conflicting arguments, the error is an `ArgResolveError` with type 'conflict' and the code `err:arg:conflict` ([ArgsValidationErrorKeys](/docs/default/variables/ArgsValidationErrorKeys.md).conflict). Its `values` has the `displayName` and `name` of the argument whose `conflicts` names the other one, and the `conflictDisplayName` and `conflictName` of the other one. `displayName` and `conflictDisplayName` show an option as it was written, such as `'-p'`, and `name` and `conflictName` are the schema keys. When both name each other, `name` is the one that comes first in the schema. A positional argument can be on either side, such as `[file]` and `--stdin`. It conflicts when it is given, and it is shown by its name, such as `'file'` (in kebab-case with `toKebab`), as in its other errors. The message names the argument given as `name` first: `'file' conflicts with '--stdin'` or `'--stdin' conflicts with 'file'`. Conflicts only need to be defined on one side - if option A defines a conflict with option B, the conflict is automatically detected when both are used, regardless of whether B also defines a conflict with A. Supports both single option name or array of option names. Option names must match the property keys in the schema object exactly (no automatic conversion between camelCase and kebab-case).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `default` _(optional)_     | `string \| boolean \| number`                                             | Default value used when the argument is not provided. An option that is given without a value, or with a value that is rejected, also gets its default, along with the error. The type must match the argument's `type` property: - `string` type: string default - `boolean` type: boolean default - `number` type: number default - `enum` type: one of the `choices` values, or a value that a `parse` of your own returns - `positional`/`custom` type: string, boolean, or number default The default is used as is and never goes through `parse`, including when an option is given without a value. An explicit empty value, such as `--name=` or `-n ''`, is a value, not a missing one: a `string` option without `parse` gets `''` instead of the default, unless it is `required`. What `parse` returns is a value too, even `undefined` or `null`, and the default does not replace it. The value of a `multiple` argument is an array, so its default becomes the only element of the array: `default: 'latest'` gives `['latest']`. The default of an `enum` option with `choices` is checked when it would be used, that is, when no value from the command line is used: one that is not one of the choices is reported as an `ArgResolveError` with type 'type' and the code `err:arg:invalid-default` ([ArgsValidationErrorKeys](/docs/default/variables/ArgsValidationErrorKeys.md).invalidDefault), and is not used. With a `parse` function of your own, or a `map()` transform, the default is a value that the function returns, which need not be one of the choices, and it is not checked. `choice()` returns the value as is, so its default is checked. For positional arguments, `multiple` ones included, the default is used when no value is left for the argument: when the positional values run out, or when the remaining ones are preserved for later required positional arguments. With `required: true`, the default is not used, and the argument is reported as required instead.                                                                                                                                             |
| `deprecated` _(optional)_  | `boolean \| string`                                                       | Mark the argument as deprecated: `true`, or a text that tells what to use instead, such as `'Use --output.'`. Like [ArgSchema.hidden](#property-hidden), this is metadata for the tools that read the schema, such as a CLI framework that warns when a deprecated argument is given and leaves it out of the help. It does not affect parsing, validation, required checks, defaults, conflicts, or resolved values: a deprecated argument still works. `false`, like leaving it out, means that the argument is not deprecated.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `description` _(optional)_ | `string`                                                                  | Human-readable description of the argument's purpose. Used for help text generation and documentation. Should be concise but descriptive enough to understand the argument's role.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `hidden` _(optional)_      | `boolean`                                                                 | Hide the argument from generated help or usage output. This is metadata for renderers. It does not affect parsing, validation, required checks, defaults, conflicts, or resolved values.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `metavar` _(optional)_     | `string`                                                                  | Display name hint for help text generation. Provides a meaningful type hint for the argument value in help output. Particularly useful for `type: 'custom'` arguments where the type name would otherwise be unhelpful. For a `custom` option that is given without a value, it is also the `expected` in the `values` of the `err:arg:missing-value` error ([ArgsValidationErrorKeys](/docs/default/variables/ArgsValidationErrorKeys.md).missingValue), which is `'custom'` without it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `multiple` _(optional)_    | `true`                                                                    | Allows the argument to accept multiple values. When `true`, the resolved value becomes an array. When the argument is not given and has no `default`, its value is `undefined`, not an empty array. For options: can be specified multiple times (--tags foo --tags bar) For positional: collects remaining positional arguments after preserving values for later required positional arguments. Note: Only `true` is allowed (not `false`) to make intent explicit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `negatable` _(optional)_   | `boolean`                                                                 | Enables negation for boolean arguments using `--no-` prefix. When `true`, allows users to explicitly set the boolean to `false` using `--no-option-name`. When `false` or omitted, only positive form is available. Only applicable to `type: 'boolean'` arguments. The negated name is always `no-` followed by the full option name. An option named `no-cache` is negated by `--no-no-cache`, and `--no-cache` sets it to `true`. The negated form does not take a value. `--no-flag=<value>` is reported as `err:arg:unexpected-value` ([ArgsValidationErrorKeys](/docs/default/variables/ArgsValidationErrorKeys.md).unexpectedValue).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `parse` _(optional)_       | `(value: string) => any`                                                  | Custom parsing function, used in place of the parsing of the argument's `type`. Required when `type: 'custom'`: if it is missing or not a function, [resolveArgs](/docs/default/functions/resolveArgs.md) and `parse()` throw a `TypeError`, whether or not the argument is given. The function receives the raw string value and must return the parsed result. It should throw an Error (or subclass) if parsing fails. The function's return type becomes the resolved argument type. `parse` is called synchronously, and what it returns becomes the value, even `undefined` or `null`, so throw to reject a value. An `async` function returns a promise, and the promise becomes the value as is: it is not awaited, and its rejection is not reported as an error. Await the value, or each of its elements with `multiple` (for example with `Promise.all()`), and handle the rejection yourself: a rejection that nothing handles is an unhandled rejection, which ends a Node.js process by default. A `boolean` option calls `parse` with `'true'`, or `'false'` for the negated form. Other options call it only with a value from the command line: when the option is given without a value, `parse` is not called and the missing value is reported as `err:arg:missing-value` ([ArgsValidationErrorKeys](/docs/default/variables/ArgsValidationErrorKeys.md).missingValue). When that error may suggest the argument after the option as its value, such as `--port=-5` for `--port -5`, a `parse` function of your own is not called to check it either: only the `parse` functions of `string()`, `number()`, `integer()`, `float()` and `choice()`, which have no side effects, are called for that. An explicit empty value, such as `--name=` or `-n=`, is passed as `''` unless `required: true` is set. An `enum` option with `choices` calls it only with one of them. Any other value, an explicit empty one included, is reported as `err:arg:invalid-choice` ([ArgsValidationErrorKeys](/docs/default/variables/ArgsValidationErrorKeys.md).invalidChoice), except that a required option reports an explicit empty value as required.       |
| `required` _(optional)_    | `boolean`                                                                 | Marks the argument as required. When `true`, the argument must be provided by the user. If it is missing, the error is an `ArgResolveError` with type 'required' and the code `err:arg:required-option` ([ArgsValidationErrorKeys](/docs/default/variables/ArgsValidationErrorKeys.md).requiredOption), or `err:arg:required-positional` ([ArgsValidationErrorKeys](/docs/default/variables/ArgsValidationErrorKeys.md).requiredPositional) for a positional argument. Its `values` has the `displayName` as in the message, such as `'--name'` for an option (`'--name' or '-n'` with the short name `n`) and `'file'` for a positional argument, and the `name`, which is the schema key. An option that is given without a value is reported as `err:arg:missing-value` ([ArgsValidationErrorKeys](/docs/default/variables/ArgsValidationErrorKeys.md).missingValue) instead, because the option itself was given. An explicit empty value, such as `--name=` or `-n ''`, is still reported as required, but the option counts as given: it is `true` in `explicit` and takes part in conflicts, as any other given option does. For single-value positional arguments, omitting `required` keeps the argument required for compatibility, unless it has a `default`, which makes it optional. A `multiple` positional argument is optional unless `required: true` is set. Set `required: false` to make a positional argument explicitly optional. Optional positional arguments leave enough input values for later required positional arguments before consuming a value. In the type of the values, such as [ArgValues](/docs/default/type-aliases/ArgValues.md), a single-value positional argument whose `required` may be `false`, such as one of type `boolean`, is optional, as it may be missing, unless it has a `default`. An optional `required` of type `boolean`, as declared here, says nothing, and keeps it required. TypeScript widens a `required: true` to `boolean` in a schema written apart from the call, such as `{ type: 'positional' as const, required: true }`, which types the argument as optional: write such a schema `as const`. |
| `short` _(optional)_       | `string`                                                                  | Single character alias for the long option name. As example, allows users to use `-x` instead of `--extended-option`. Only valid for non-positional argument types.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `toKebab` _(optional)_     | `true`                                                                    | Converts the argument name from camelCase to kebab-case for CLI usage. When `true`, a property like `maxCount` becomes available as `--max-count`. This allows [CAC](https://github.com/cacjs/cac) user-friendly property names while maintaining CLI conventions. The `toKebab` option of [resolveArgs](/docs/default/functions/resolveArgs.md) and `parse()` applies it to all arguments, as in `resolveArgs(args, tokens, { toKebab: true })`. Note: Only `true` is allowed (not `false`) to make intent explicit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `type`                     | `"string" \| "boolean" \| "number" \| "enum" \| "positional" \| "custom"` | Type of the argument value. - `'string'`: Text value - `'boolean'`: `true`/`false` flag (can be negatable with `--no-` prefix). `--flag=true` and `--flag=false` set the value explicitly; any other value after `=` is a type error - `'number'`: Numeric value (parsed as integer or float) - `'enum'`: One of predefined string values (requires `choices` property, unless the argument has a `parse` function) - `'positional'`: Non-option argument by position - `'custom'`: Custom parsing with user-defined `parse` function Any other `type`, or no `type`, is a mistake that only untyped code can make: if the argument has no `parse` function, [resolveArgs](/docs/default/functions/resolveArgs.md) and `parse()` throw an `Error`, whether or not the argument is given.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

### choices Examples

Enum choices:

```ts
{
  logLevel: {
    type: 'enum',
    choices: ['debug', 'info', 'warn', 'error'] as const,
    default: 'info',
    description: 'Logging verbosity level'
  },
  format: {
    type: 'enum',
    choices: ['json', 'yaml', 'toml'],
    description: 'Output format'
  }
}
```

### conflicts Examples

Single conflict (bidirectional definition):

```ts
{
  summer: {
    type: 'boolean',
    conflicts: 'autumn'  // Cannot use --summer with --autumn
  },
  autumn: {
    type: 'boolean',
    conflicts: 'summer'  // Can define on both sides for clarity
  }
}
```

Single conflict (one-way definition):

```ts
{
  summer: {
    type: 'boolean',
    conflicts: 'autumn'  // Only defined on summer side
  },
  autumn: {
    type: 'boolean'
    // No conflicts defined, but still cannot use with --summer
  }
}
// Usage: --summer --autumn reports an error
// Error: "'--summer' conflicts with '--autumn'"
```

Multiple conflicts:

```ts
{
  port: {
    type: 'number',
    conflicts: ['socket', 'pipe'],  // Cannot use with --socket or --pipe
    description: 'TCP port number'
  },
  socket: {
    type: 'string',
    conflicts: ['port', 'pipe'],    // Cannot use with --port or --pipe
    description: 'Unix socket path'
  },
  pipe: {
    type: 'string',
    conflicts: ['port', 'socket'],  // Cannot use with --port or --socket
    description: 'Named pipe path'
  }
}
// These three options are mutually exclusive
```

With kebab-case conversion:

```ts
{
  summerSeason: {
    type: 'boolean',
    toKebab: true,  // Accessible as --summer-season
    conflicts: 'autumnSeason'  // Must use property key, not CLI name
  },
  autumnSeason: {
    type: 'boolean',
    toKebab: true  // Accessible as --autumn-season
  }
}
// Error: "'--summer-season' conflicts with '--autumn-season'"
```

### default Examples

Default values by type:

```ts
{
  host: {
    type: 'string',
    default: 'localhost'  // string default
  },
  verbose: {
    type: 'boolean',
    default: false        // boolean default
  },
  port: {
    type: 'number',
    default: 8080         // number default
  },
  level: {
    type: 'enum',
    choices: ['low', 'high'],
    default: 'low'        // must be in choices
  }
}
```

### deprecated Examples

The old name of an option, kept while the scripts that use it move to the new one:

```ts
{
  output: {
    type: 'string',
    description: 'Output format'
  },
  format: {
    type: 'string',
    deprecated: 'Use --output.'
  }
}
```

### description Examples

Descriptive help text:

```ts
{
  config: {
    type: 'string',
    description: 'Path to configuration file'
  },
  timeout: {
    type: 'number',
    description: 'Request timeout in milliseconds'
  }
}
```

### hidden Examples

Hidden compatibility option:

```ts
{
  legacy: {
    type: 'string',
    hidden: true,
    description: 'Deprecated compatibility option'
  }
}
```

### metavar Examples

Metavar usage:

```ts
{
  port: {
    type: 'custom',
    parse: (v: string) => parseInt(v, 10),
    metavar: 'integer',
    description: 'Port number (1-65535)'
  }
}
// Help output: --port <integer>  Port number (1-65535)
```

### multiple Examples

Multiple values:

```ts
{
  tags: {
    type: 'string',
    multiple: true,  // --tags foo --tags bar → ['foo', 'bar']
    description: 'Tags to apply'
  },
  files: {
    type: 'positional',
    multiple: true   // Collects all remaining positional args
  }
}
```

### negatable Examples

Negatable boolean:

```ts
{
  color: {
    type: 'boolean',
    negatable: true,
    default: true,
    description: 'Enable colorized output'
  }
  // Usage: --color (true), --no-color (false)
}
```

### parse Parameters

| Name    | Type     | Description                        |
| ------- | -------- | ---------------------------------- |
| `value` | `string` | Raw string value from command line |

### parse Returns

`any` — Parsed value of any type

### parse Throws

- `Error` — Error or subclass when value is invalid

### parse Examples

Custom parsing functions:

```ts
{
  config: {
    type: 'custom',
    parse: (value: string) => {
      try {
        return JSON.parse(value)  // Parse JSON config
      } catch {
        throw new Error('Invalid JSON configuration')
      }
    },
    description: 'JSON configuration object'
  },
  date: {
    type: 'custom',
    parse: (value: string) => {
      const date = new Date(value)
      if (isNaN(date.getTime())) {
        throw new Error('Invalid date format')
      }
      return date
    }
  }
}
```

### required Examples

Required arguments:

```ts
{
  input: {
    type: 'string',
    required: true,  // Must be provided: --input file.txt
    description: 'Input file path'
  },
  source: {
    type: 'positional',
    required: true   // First positional argument must exist
  }
}
```

### short Examples

Short alias usage:

```ts
{
  verbose: {
    type: 'boolean',
    short: 'v'  // Enables both --verbose and -v
  },
  port: {
    type: 'number',
    short: 'p'  // Enables both --port 3000 and -p 3000
  }
}
```

### toKebab Examples

Kebab-case conversion:

```ts
{
  maxRetries: {
    type: 'number',
    toKebab: true,        // Accessible as --max-retries
    description: 'Maximum retry attempts'
  },
  enableLogging: {
    type: 'boolean',
    toKebab: true         // Accessible as --enable-logging
  }
}
```

### type Examples

Different argument types:

```ts
{
  name: { type: 'string' },        // --name value
  verbose: { type: 'boolean' },     // --verbose (--no-verbose needs negatable: true)
  port: { type: 'number' },         // --port 3000
  level: { type: 'enum', choices: ['debug', 'info'] },
  file: { type: 'positional' },     // first positional arg
  config: { type: 'custom', parse: JSON.parse }
}
```
