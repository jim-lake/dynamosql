# Writing a synchronous expression handler

This document defines how to write a handler that returns a `static` or `row` result. It applies to operators, scalar functions, and the arms of conditional functions. `docs/GET_VALUE_ASYNC.md` covers handlers that control when their operands are evaluated. `docs/GET_VALUE.md` describes the overall design.

The reference implementations are `plus`, `minus` and `multiply` in `src/lib/expression/value/operators.ts`. A new handler matches their structure.

## Contract

A handler has the signature `(expr, state: CompileState) => GetValueResult`. It runs once per statement, at compile time. It returns one of three result kinds:

- `{ kind: 'static', value }`: the value is fixed for the statement. Callers read `value` and never call a function.
- `{ kind: 'row', func }`: the value depends on the row. Callers call `func(state, row)` synchronously.
- `{ kind: 'async', func }`: a reachable operand is asynchronous. Callers `await func(state, row)`.

A synchronous handler returns `static` or `row`. It returns `async` only when it is asynchronous itself, as `SLEEP` is.

Evaluators return the bare SQL value. SQL `NULL` is JavaScript `null`. No evaluator returns an error object, a `{ type, value }` cell, or any other wrapper.

The rules in "MysqlType and MysqlValue" in `docs/GET_VALUE.md` apply to every handler. A `MysqlType` never implies a JavaScript value type, and a value's JavaScript type never implies a `MysqlType`. Converting a value for no reason is always disallowed.

## Where the code lives

- Arithmetic and other binary operators: `src/lib/expression/value/operators.ts`, registered in `OperatorHandlers` under the parser's operator string uppercased (`'+'`, `'DIV'`, `'MOD'`, `'%'`). Run `npm run query:parse` to see the exact operator string, and register every spelling the parser produces.
- Conditional and comparison functions: `src/lib/expression/value/func_compare.ts`, registered in `CompareFunctions` under the lowercase function name.
- Other scalar functions: `src/lib/expression/value/functions.ts`, registered in `FunctionHandlers` under the lowercase function name.
- The only export of `src/lib/expression/value/index.ts` is `compileAsync`. Everything else in that directory is internal. Code outside the directory imports only `compileAsync` and the contract types in `src/lib/expression/evaluate.ts`.

## Typing

- The output type comes only from `getExprMysqlType(expr, state)`. Read it once, at the top of the handler.
- Throw `SQLError({ err: 'ER_NOT_SUPPORTED_YET' })` at compile time when `getExprMysqlType` returns `null` or an output type the handler does not implement.
- Never infer a type from a runtime value. Never inspect `typeof`, `instanceof`, or `Buffer.isBuffer` of a value to decide how to compute.
- Never assume a value's JavaScript type from its `MysqlType`. A `VARBINARY` value can be a `string`. Convert with a `sql_conversion` helper when the operation needs a specific form.
- Never convert a result to match its output type when the operation does not need it. `Buffer.from(...)` on a binary result is always wrong.
- Operand types come from `getExprMysqlType(operandExpr, state)`, also read at compile time.
- Nullability comes from `getExprMysqlType`. No code sets result metadata from the values a query returns.
- Do not change `getExprMysqlType` or any other typing code to make a handler work. If its type differs from MySQL's, report the difference.

## Choosing the arithmetic

Pick one conversion and one operation at compile time, from the output type:

- `BIGINT` output: convert operands with `convertBigInt` and use bigint arithmetic. Range-check the result against signed or unsigned 64-bit bounds from `info.unsigned`, and throw `ER_DATA_OUT_OF_RANGE` when it is out of range.
- Every other numeric output, including `INT` and the other integer types: convert operands with `convertNum` and use number arithmetic. Throw `ER_DATA_OUT_OF_RANGE` when the result is not finite. When the output type is `DECIMAL`, round with `roundDecimalText(result, info.scale)`.
- Only BIGINT math produces a bigint. A number path returns a number even when the output type is BIGINT; consumers convert with `convertNum` when they need to.
- When a BIGINT output can have a non-integer operand (for example `7 DIV 2.5`), decide at compile time from the operand types whether to use exact bigint math or number math. Never decide per row.
- A temporal operand on the number path converts with `convertNum`, which yields its numeric form (`YYYYMMDD`, `YYYYMMDDhhmmss`, `hhmmss`). This matches MySQL for date arithmetic without an INTERVAL.
- Temporal arithmetic with an INTERVAL operand converts the interval side with `createSQLInterval(value, unit)` and the date side with `convertDateTimeOrDate`, and computes with `SQLInterval.add`. A string result type formats the result with `convertString`.

Each conversion is chosen per side when the sides differ (`convertLeft`, `convertRight`), and both are chosen before any operand is compiled into a closure.

## Compiling operands

- A synchronous handler compiles each operand with `getValue(operandExpr, state)`. `getValue` returns `static` or `row`. An async operand is recorded on the compile state and replaced with a synchronous reader, and the compiler wraps the handler's result so that the operand is awaited before the handler's function runs.
- Pass `state` through unchanged. It carries the aggregate and window scope that nested handlers check.
- Compile each operand exactly once.

## Branching on result kind

Every branch on `kind` happens at compile time, never inside a returned function. Handle the cases in this order:

1. Both operands static. Convert both. If either is `null`, return `{ kind: 'static', value: null }`. Otherwise compute the result and return it as `static`.
2. Left static, right row. Convert the left value once. If it is `null`, return static `null`. Otherwise return a `row` function that converts only the right operand's row value.
3. Left row, right static. Convert the right value once. If it is `null`, return static `null`. Otherwise return a `row` function that converts only the left operand's row value.
4. Both operands row. Return a `row` function that converts both row values.

A returned function contains no `kind` check. When one operand is static, its converted value is captured in the closure and the closure never touches that operand's result object.

## Folding constants

- A handler folds its own static operands, as in case 1 above. There is no generic constant folding in the compiler; each handler is responsible for returning `static` when its inputs allow it.
- When computing a static result throws an `SQLError`, catch it and return `{ kind: 'row', func: () => { throw err; } }`. The error then surfaces only on rows that evaluate the expression, so an unselected `IF` arm such as `IF(1, 1, 9223372036854775807 + 1)` does not raise it. Rethrow any error that is not an `SQLError`.
- A static operand that converts to `null` makes the result static `null` when the operation propagates NULL.

## SQL semantics inside the function

- NULL in either operand returns `null` for operators that propagate NULL.
- Error codes match MySQL exactly for valid statements. Error messages do not need to match.
- Never emit, store, or return a warning. In non-strict mode, return MySQL's result silently. In strict mode, throw the error MySQL raises.
- When behavior depends on the statement type, read `state.isWrite` and `state.session.strictMode` at compile time and choose the behavior before building the function. Division by zero is the model: a SELECT returns `null`; a strict INSERT or UPDATE throws `ER_DIVISION_BY_ZERO`.
- Read execution values such as the abort signal from the `state` passed to the function at evaluation time (`runState.signal`). Never read them from the session.

## Code style

- No helper functions that wrap a single expression, and no one-line functions. Write the conversion or the check inline.
- Inline any function that has only one caller. Extract a shared function only when it has at least two callers now, or is recursive.
- No generic adapters that turn a result into a function (`toRowFunc`-style). Write `() => value` inline where a static value must be called like a function.
- No non-null assertions (`!`).
- No comments, except on the public external interface.
- No new conversion helpers. Use `convertNum`, `convertBigInt`, `convertString`, `convertDateTimeOrDate` and the other helpers in `src/lib/helpers/sql_conversion.ts`.
- Import directly from the defining module. Do not add re-export chains.
- Each operator is its own complete function. Do not share an implementation between operators, and do not parameterize one operator to implement another.
- The code reads top to bottom: type, arithmetic choice, operand compilation, then the four kind cases.
- Match the Prettier style: single quotes, 2-space indent, ES5 trailing commas. Run `npm run lint`; never run `npm run pretty` unless asked.

## Verification

- Before writing code, check the behavior on MySQL with `npm run query:mysql`, the parse tree with `npm run query:parse`, and DynamoSQL's result and field types with `npm run query:session`.
- Add tests as statements in `.sql` files under `test/expression/`, registered with `runTests` and `verify_field_types: true`. Put statements that test error codes in a `_error.sql` file registered with `allowedErrors: 'SAME_CODE'`.
- Test only expressions built from implemented features.
- Cover static and column operands in every combination, NULL, each output type the handler supports, overflow, folding past an unselected `IF` arm, and the handler inside `SUM` (aggregate and window).
- A handler is complete when `npm run ts:check` and `npm run lint` pass and its test files pass with `npm test -- --grep <sql file name>`.
