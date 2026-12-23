# Interface: ParserOptions

Parser Options.

## Signature

```ts
export interface ParserOptions
```

## Properties

| Name                                | Type      | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `allowCompatible` _(optional)_      | `boolean` | [Node.js parseArgs](https://nodejs.org/api/util.html#parseargs-tokens) tokens compatible mode. **Default:** `false`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `allowNegativeNumbers` _(optional)_ | `boolean` | Whether to read an argument that starts with a negative number as a positional argument, not as short options. An argument starts with a negative number when a digit, or a `.` and a digit, comes after its `-`, whatever follows: `-15`, `-.5`, `-7d` and `-33.86,151.21`. An option that takes a value takes it, as any other positional argument after the option: `--port -5` gives `--port` the value `-5`. A short option whose name is a digit cannot be given with it: `-1` is a positional argument, even when the schema has an option with `short: '1'`. A digit after another letter is read as without it, such as `-p5` and `-p-5`. **Default:** `false` |
