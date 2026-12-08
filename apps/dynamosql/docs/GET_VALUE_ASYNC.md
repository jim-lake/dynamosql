# Writing a short-circuiting or asynchronous expression handler

This document defines how to write a handler that controls when its operands are evaluated, such as `IF`, `IFNULL`, `COALESCE` and `CASE`, and a handler that is itself asynchronous, such as `SLEEP`. It extends `docs/GET_VALUE_SYNC.md`; every rule there applies here too, including typing, conversion, error handling and code style. `docs/GET_VALUE.md` describes the overall design.

The reference implementations are `ifHandler`, `firstNonNull` and `caseHandler` in `src/lib/expression/value/func_compare.ts`, and `sleepHandler` in `src/lib/expression/value/functions.ts`.

## Result kinds

A handler returns `static`, `row` or `async`:

- `static` when compile-time decisions settle the value.
- `row` when the value depends on the row and nothing the evaluation can reach is asynchronous.
- `async` when anything the evaluation can reach is asynchronous.

The kind is determined by the operands that evaluation can reach. An operand that a static decision makes unreachable does not affect the kind.

## Choosing the accessor

- Compile an operand with `getValueAsync(operandExpr, state)` when the handler decides whether and when to evaluate it. `getValueAsync` returns the operand's real kind, including `async`, and the handler calls or awaits it only on the rows that reach it.
- Compile an operand with `getValue(operandExpr, state)` when the handler always evaluates it before computing. An async operand is then awaited by the compiler before the handler's function runs.
- Short-circuiting handlers use `getValueAsync` for every condition and result arm.
- Pass `state` through unchanged in both cases.

## Compile only what can be reached

- Compile operands in SQL evaluation order.
- When a compiled condition or argument is `static`, make the decision at compile time and stop. Never call `getValueAsync` or `getValue` on an operand that a static decision makes unreachable. A skipped branch is never compiled, never registers an aggregate, and never costs anything at run time.
- `IF` with a static condition compiles only the selected arm and returns it, keeping that arm's kind.
- `IFNULL` and `COALESCE` compile arguments left to right. A static `null` argument is dropped. The first static non-NULL argument ends compilation: if it is the first remaining argument it is returned directly, otherwise it becomes the final fallback.
- `CASE` drops a `WHEN` whose condition is static and cannot match, without compiling its result. A `WHEN` that matches statically ends compilation, and its result becomes the final fallback. When every `WHEN` is dropped, the `CASE` returns the compiled `ELSE`, or static `null` without one.
- When the decision depends on the row, compile every operand the evaluation can reach, once, at compile time. Do not defer compilation to run time; aggregate and window operands must be registered before the group and window stages run.

## Converting arms to the output type

- The output type comes from `getExprMysqlType(expr, state)` for the whole expression.
- Each result arm converts to the output type through the shared `compileArm(armExpr, state, to)` in `func_compare.ts`. It converts only when the conversion changes the value: a different type family, or a different DECIMAL scale. An arm whose value is already valid for the output type, such as a binary arm in a binary result, is returned unchanged. Conversion for no reason is always disallowed (see "MysqlType and MysqlValue" in `docs/GET_VALUE.md`).
- A static arm is converted once at compile time. A `row` or `async` arm is converted inside its own function after the real value is read.
- A condition is not converted to the output type. It is tested with `convertTruthValue(value) === 1`.

## Preparing functions before the closure

- Before building the returned function, resolve every reachable operand to a plain callable. A static result becomes `() => value`; a `row` or `async` result uses its `func`.
- Decide at compile time every per-operand choice the function needs: comparison method, conversion, collation, whether a static value can ever match. A `CASE` `WHEN` value that is static is converted once, before the closure.
- The returned function contains no `kind` check and makes no type decision.

## Choosing the returned kind

- Return `row` when every reachable operand is static or row. The row function calls each operand synchronously and never awaits.
- Return `async` when any reachable operand is async. The async function evaluates operands in SQL order and awaits a value only when it is a promise:

```ts
const result: unknown = func(runState, row);
const value: unknown = result instanceof Promise ? await result : result;
```

- Never `await` a value that is not a promise. An unnecessary `await` costs a microtask on every row.
- Build both variants only when both can occur. Choose between them once, at compile time, from the operand kinds.

## Evaluation order and side effects

- Evaluate a `CASE` operand once per row, before any `WHEN`.
- Evaluate conditions in order until the first match, then evaluate only that match's result.
- An operand that evaluation does not reach on a row produces no side effects and raises no errors on that row.
- An error in an evaluated operand propagates in evaluation order.

## Asynchronous handlers

- An asynchronous handler such as `SLEEP` compiles its arguments with `getValue`, so they arrive synchronous, and returns `kind: 'async'`.
- Convert a static argument once at compile time. A row argument is read and converted inside the async function.
- Observe the abort signal from the evaluation state: `const { signal } = runState`. Pass it to timers and other cancellable work. When the signal aborts, throw `SQLError({ err: 'ER_QUERY_INTERRUPTED' })`.
- Never read the signal or any other execution value from the session.

## Consumers of a compiled result

- A consumer branches on `kind` once and takes the matching path:
  - `static`: use `value`.
  - `row`: call `func(state, row)` synchronously.
  - `async`: `await func(state, row)`.
- A consumer that runs inside synchronous code (such as a join `ON` callback) throws `ER_NOT_SUPPORTED_YET` when the expression it compiles returns an `async` result.

## Code style

- Every rule in `docs/GET_VALUE_SYNC.md` applies.
- A local helper inside a handler is allowed only when it is called from more than one place within that handler, as `compileArm` is shared by `IF`, `IFNULL`, `COALESCE` and `CASE`.
- Do not build a chain of nested closures, one per operand. Collect the reachable operands into an array and loop over them in one function, as `firstNonNull` and `caseHandler` do.
- Do not use `reduce` or `reduceRight` to assemble evaluators.

## Verification

- Verify each case against MySQL before writing code, as described in `docs/GET_VALUE_SYNC.md`.
- Cover static, column and async operands. Cover a static decision that skips an operand which would sleep (`COALESCE(1, SLEEP(5))`), overflow (`IF(1, 1, 9223372036854775807 + 1)`), or register an aggregate (`IF(1, 1, SUM(x))`). Cover a row decision with an async arm (`IF(flag, SLEEP(0.01), 0)`), NULL operands, type merging between arms, and the handler inside `SUM`.
- A handler is complete when `npm run ts:check` and `npm run lint` pass and its test files pass with `npm test -- --grep <sql file name>`.
