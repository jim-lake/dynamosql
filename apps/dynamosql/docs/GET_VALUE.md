# Expression evaluation

The expression compiler compiles each bound expression once per statement. Row evaluation calls the compiled function with `(state, row)`. Function lookup, argument-count validation, column binding, output typing, and collation resolution happen during compilation, including for statements that produce zero rows.

## Output types

`getExprMysqlType(expr, state)` defines the output type of every expression. Its rules cover literals, column references, operators, scalar functions, aggregates, and windows. The evaluator and result-column metadata use the same resolution, including signedness, precision, and scale where applicable.

Every evaluation path uses that resolved output type. Operators can coerce operands for arithmetic, comparison, or truth testing. They convert the result to the declared output type. All output-type inference, including type promotion and the combination of branch types, belongs exclusively to `getExprMysqlType`.

Evaluators return the SQL value directly. SQL `NULL` is the JavaScript value `null`. A consumer that needs an operand's SQL type or decimal scale obtains it from the operand's resolved metadata at compile time. For example, `DECIMAL` and `DOUBLE` can both produce a JavaScript number. A comparison uses the compiled operand types to select the conversion. Assigning to a user variable stores the value with the assigned expression's resolved type so a subsequent statement can type the variable.

For `CASE`, the resolver considers every `THEN` and `ELSE` expression before folding conditions. For `IF`, it considers both result arms. For example, `CASE WHEN 1 THEN 1 ELSE 'a' END` produces the string `'1'`. The `ELSE` expression contributes to the type even though only the `THEN` value is used. A selected `NULL` retains the expression's resolved output type. The same typing rules apply to static, row, and async results.

## MysqlType and MysqlValue

These rules apply to every handler, operator, aggregate, window, stage, and consumer.

- `MysqlType` is the SQL type of an expression. `getExprMysqlType(expr, state)` resolves it at compile time, and nothing else does.
- `MysqlValue` is the JavaScript value an evaluator returns: `null`, `string`, `number`, `bigint`, `Buffer`, `SQLDate`, `SQLDateTime`, `SQLTime`, `SQLInterval`, or `SQLJson`.
- A `MysqlType` does not imply a JavaScript value type, explicitly or implicitly. A `VARBINARY` or `BLOB` value can be a `string` or a `Buffer`. A `BIGINT` value can be a `number` or a `bigint`. A `DECIMAL` value can be a `number` or a `string`. A `VARCHAR` value can be a `string` or a `Buffer`. Each of these is valid and is not a bug.
- A JavaScript value type does not imply a `MysqlType`. Never infer an SQL type, scale, charset, or collation from a value, from `typeof`, `instanceof`, `Buffer.isBuffer`, `getDecimals()`, `getFraction()`, or any other runtime inspection.
- A consumer never assumes a value's JavaScript type from its `MysqlType`. A consumer that needs bytes, a string, a number, or a temporal object gets it with the matching helper from `src/lib/helpers/sql_conversion.ts` (`convertString`, `convertNum`, `convertBigInt`, `convertDateTime`, and so on), or with the shared byte helper in `func_string_encoding.ts`. That helper accepts every representation the value can have.
- Charset and collation come only from `getExprCollation(expr, state)`, at compile time. A handler that needs a byte encoding chooses it once at compile time from that result.

### Conversion for no reason is always disallowed

Never convert a value unless the operation needs the converted form to compute its result. No exceptions.

- Do not convert a value only to make it match its `MysqlType`. `Buffer.from(text)` on a `VARBINARY` result, `String(value)` on a `VARCHAR` result, or `BigInt(value)` on a `BIGINT` result is always wrong when the operation does not use the converted form.
- Do not convert a result for the benefit of the next consumer. The next consumer converts if it needs to.
- Pass a value through unchanged when the operation does not change it. A branch arm whose type equals the output type, or that differs only in a way that does not change the value, is returned as is.
- An operation that does need a converted form, such as arithmetic needing a number or a byte function needing bytes, converts once, as close to the use as possible. It chooses the conversion at compile time from the operand's `MysqlType`.

## Compiled expressions

```ts
type RowFunc = (state: EvaluationState, row: SourceRow) => unknown;
type AsyncFunc = (state: EvaluationState, row: SourceRow) => Promise<unknown>;

type SyncGetValueResult =
  { kind: 'static'; value: unknown } | { kind: 'row'; func: RowFunc };

type GetValueResult = SyncGetValueResult | { kind: 'async'; func: AsyncFunc };
```

A static value is stable for the statement. Deterministic scalar expressions with static arguments can be folded. SQL evaluation errors throw `SQLError`. An async evaluator rejects with the same error. If constant folding encounters a SQL evaluation error, the compiler returns a synchronous evaluator that throws it when invoked. Thus an unselected branch, or an argument over zero input rows, can go unused without raising the error. Structural errors such as invalid argument counts throw during compilation.

A row function reads the current row or execution state synchronously. Column readers bind the source, column name or projected result index, and case sensitivity once. `RAND()`, `UUID()`, `@var`, `:=`, and `VALUES()` evaluate at their point of use. Statement constants such as `NOW()` use the statement's value. Consumers treat child results and values held in aggregate and window slots as read-only.

Each query block owns its column bindings, aggregate and window registrations, and projected-column dependencies. Compiled functions read execution-specific values, including the session, inserted row, and abort signal, from the state passed to them. Each logical output row owns its result slots.

## Async evaluation and short-circuiting

`SLEEP` and the named-lock functions return `async`. With entirely synchronous inputs, an eager function receives static values or direct synchronous row readers.

`compileAsync(expr, state)` compiles a root expression and is the only export. Inside the compiler, handlers obtain operands through two accessors, which run synchronously during compilation. The accessor a handler calls determines who evaluates that operand.

| Accessor                     | Returns              | Evaluation contract                                                                                                                                                                                 |
| ---------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getValue(expr, state)`      | `SyncGetValueResult` | The caller requests a synchronous operand. For an async child, the compiler records the child in the compile context's list of async operands and supplies a synchronous reader for its result.     |
| `getValueAsync(expr, state)` | `GetValueResult`     | The caller receives the child's original kind. An async child is returned as a callable evaluator and stays out of the caller's eager operand list. The caller decides when to invoke and await it. |

The `+` handler calls `getValue` for both operands. The `CASE` and `IF` handlers call `getValueAsync` for each condition and for each result arm that the condition can reach. Clause runners call `compileAsync` to obtain the root evaluator.

This choice applies at each node. In `1 + CASE WHEN flag THEN SLEEP(t) ELSE 0 END`, the outer evaluator for `+` awaits its direct operand, the compiled `CASE`. On a row where `flag` is false, `CASE` returns zero without calling `SLEEP`, and the addition returns one. The clause runner simply invokes and awaits the compiled root because its kind is `async`.

### Synchronous functions with async operands

During compilation, `getValue` retains the async child's evaluator for the immediate parent. Its synchronous wrapper of kind `row` reads the resolved value from a closure variable that the outer evaluator assigns for the current call. The parent compiles its ordinary synchronous evaluator using that reader. The compiler wraps the completed scalar parent in an outer evaluator of kind `async`.

At execution, the outer evaluator evaluates the operands once in SQL argument order, including synchronous operands with side effects. It awaits each async child at its position into local variables. Once every operand is ready, it assigns the locals to the call site's closure variables and invokes the parent's synchronous evaluator with `(state, row)`, with no `await` between the assignment and the call. Reads within that call return the assigned results. Because the assignment and the call happen in one synchronous step, nested calls, re-entry, and different rows in flight see their own values.

The promise returned by `SLEEP(t)` resolves to zero when its timer completes. For `SLEEP(t) + 1`, the addition receives a synchronous left-operand reader and the static value `1`. On each row the outer evaluator awaits `SLEEP(t)`, assigns its result to the reader's closure variable, and then calls the addition. The addition reads that result synchronously. Group and window runners read the same list of async operands, await them in SQL argument order, and use the same handoff before invoking `add(state, row)`.

### Short-circuiting expressions

**Short-circuiting expressions take their kind from the children that evaluation can reach.** When a static condition selects a result at compile time, the expression resolves to the selected child's result, so a selected static or row child keeps the expression synchronous. Children that a static condition skips are not compiled and do not affect the kind. When the selection depends on row data, the expression returns `async` if any reachable child is async. Its evaluator controls when each child is called and awaits an async child only when SQL evaluation reaches it. An error in an evaluated child propagates in evaluation order. Skipped children produce no side effects and surface no evaluation errors.

| Expression           | Evaluation rule                                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CASE`               | Evaluate the optional case operand once. Evaluate `WHEN` conditions in order until the first match, then evaluate its result. If none match, use `ELSE` or `NULL`. |
| `IF`                 | Evaluate the condition, then exactly one result arm.                                                                                                               |
| `IFNULL`, `COALESCE` | Evaluate arguments from left to right through the first non-`NULL` value.                                                                                          |
| `AND`, `OR`          | Stop when the left operand determines the result. For a `NULL` left operand, evaluate the right operand according to SQL three-valued logic.                       |
| `ELT`, `FIELD`, `IN` | `ELT` evaluates the index and the selected argument. `FIELD` and `IN` stop searching once a match determines the result.                                           |

`NULLIF` also owns its evaluation order and propagates an async operand. Its comparison uses the operand values, and `getExprMysqlType` supplies its output type. `IF(0, SLEEP(1), 7)` resolves to the static value `7` and never starts a timer. `IF(flag, SLEEP(1), 7)` is `async` because `flag` is row data. For `CASE WHEN SLEEP(1) = 0 THEN x ELSE y END`, the condition completes before either result arm runs.

Projection, predicates, join conditions, grouping keys, `HAVING`, and ordering keys consume the same three result kinds. A runner awaits an expression only on its async path. Side effects execute once at their position in the expression.

## Aggregates and groups

The compiler registers each aggregate in `state.aggregates` and gives the parent a row function that reads `row.aggValues[slot]`. Only compiled aggregates register, so an aggregate in an arm that a static condition skips gets no slot. The query block's AST still decides implicit grouping, so an aggregate anywhere in it, including an unselected arm, makes the block a single group.

```ts
import type {
  AggrFunc,
  Function as FunctionExpr,
} from 'node-sql-parser/build/mysql';

interface Accumulator {
  add(state: EvaluationState, row: SourceRow): void;
  remove(state: EvaluationState, row: SourceRow): void;
  result(state: EvaluationState, row: SourceRow): unknown;
}

type AccumulatorFactory = (state: EvaluationState) => Accumulator;
type AggregateFunction = (
  expr: AggrFunc,
  state: EvaluationState
) => AccumulatorFactory;
```

The aggregate compiles its operands through `getValue` just as an eager scalar does. Its factory creates independent accumulator state for each group or window partition. For example, `SUM(x)` captures the compiled reader for `x` and uses it in `add(state, row)`. For `SUM(SLEEP(t))`, the runner awaits the input before calling the same `add`. `COUNT(*)` counts the entering row directly.

All accumulator operations are synchronous. `add` incorporates the entering row's values, `remove` evicts the oldest row's values, and `result` returns the value with the expression's resolved output type. Rows leave a frame in the order they entered. An accumulator that needs a departing value keeps its own queue of the values it saw in `add`, and `remove` never re-reads the argument. An accumulator with nothing to evict implements `remove` as a no-op.

The factory receives the aggregate or window node, so the accumulator reads its frame from `expr.over`, or from the function's own fixed frame for a window-only function. Without `over`, or with a frame that starts at `UNBOUNDED PRECEDING` (including the default frame), the runner never calls `remove` and the accumulator keeps running state only. Any other frame needs the queue.

The group stage consumes and yields `AsyncIterable<SourceRow[]>`. It retains one representative row and one accumulator per registered aggregate for each group. At group completion it writes the results into the representative row's aggregate slots. Ordered input permits emission when the group key changes. An implicit group over empty input emits one row from fresh accumulators, without consuming argument values.

| Aggregate                         | Accumulator state                                                                                                                 |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `SUM`, `COUNT`, `AVG`, `BIT_*`    | Running totals, counts, or bit values                                                                                             |
| `MIN`, `MAX`                      | Current extremum, or a monotonic deque of candidates for a sliding frame                                                          |
| `STDDEV`, `VARIANCE`              | Count, running mean, and sum of squared deviations (Welford's algorithm), with a departing value reversed out for a sliding frame |
| `DISTINCT` aggregates             | Distinct argument keys, with occurrence counts for a sliding frame, plus the underlying accumulator                               |
| `JSON_ARRAYAGG`, `JSON_OBJECTAGG` | The array or object being built                                                                                                   |
| `GROUP_CONCAT`                    | Output bounded by `group_concat_max_len`, with order keys and values when ordering is required                                    |

## Windows and frames

```ts
type FrameBound =
  | 'unbounded'
  | 'peer_group_start'
  | 'peer_group_end'
  | 'before_peer_group'
  | number;

interface Frame {
  start: FrameBound;
  end: FrameBound;
}

interface WindowFunction {
  frame: Frame | null;
  create: AccumulatorFactory;
}

type WindowOnlyFunction = (
  expr: FunctionExpr,
  state: EvaluationState
) => WindowFunction;
```

A window-only function supplies a fixed frame or uses `frame: null` to select the explicit or default frame of its `OVER` clause. A windowed aggregate uses `frame: null` with its aggregate factory. Numeric bounds are signed row offsets from the current row. For example, `LAG(x, 2)` supplies `{ start: -2, end: -2 }`. An unbounded start or end denotes the corresponding partition boundary.

`LAG` and `LEAD` accept only a synchronous default. The compiler obtains it with `getValueAsync` and rejects an async default, such as `SLEEP(1)`, at compile time. The accumulator captures the compiled default reader. When the target row is absent, `result(state, row)` evaluates the default on the current output row. An omitted default yields `NULL`. A target row containing `NULL` supplies its own value and skips the default.

The compiler registers each window expression in `state.windows` with its partition keys, order keys and directions, frame, and accumulator factory. The parent reads `row.windowValues[slot]`. A windowed aggregate uses the same factory as its grouped form. Group results are available to window arguments, as in `LAG(SUM(x)) OVER ()`. Within a query block, a nested group aggregate raises `ER_INVALID_GROUP_FUNC_USE`. A window inside an aggregate or another window raises `ER_WINDOW_INVALID_WINDOW_FUNC_USE`.

The window runner consumes and yields `AsyncIterable<SourceRow[]>`. Functions with the same partitioning and ordering share a pass. The runner evaluates keys once per input row and uses those values and their collations for sorting and peer comparisons. It sorts when the input order requires it. Without `ORDER BY`, the whole partition is one peer group, and interleaved partitions maintain independent state.

| Function                                                      | Frame or result position                                                                                           |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Windowed aggregates, `FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE` | The specified frame, or the default frame                                                                          |
| `ROW_NUMBER`                                                  | Partition start through the current row                                                                            |
| `RANK`                                                        | Number of rows before the current peer group, plus one                                                             |
| `DENSE_RANK`                                                  | Number of peer groups through the current group                                                                    |
| `LAG(x, n)`, `LEAD(x, n)`                                     | The single row at offset `-n` or `+n`. Evaluate the default on the current row only when the target row is absent. |

Frame bounds include partition boundaries, row offsets, and peer-group boundaries. The default frame is the entire partition without `ORDER BY`, or partition start through the end of the current peer group with `ORDER BY`. The runner clips frames at partition boundaries.

A growing frame adds each entering input once. A sliding frame calls `remove` for each outgoing input. Each argument is evaluated once, on entry, so volatile and async arguments keep their evaluation count. The runner emits a row when its window slots are ready and releases inputs once the remaining frames can no longer use them. For example, `LEAD(x, n)` needs at most `n` pending rows per partition. Scalar-only queries stream without a group or window buffer.

## Cancellation

Each running statement owns an `AbortController`. Its signal is available as `state.signal` throughout the statement and its subqueries. `SLEEP` timers, lock acquisition and polling, and DynamoDB requests observe that signal. Pipeline stages check it once per batch. The statement's abort reason is an `SQLError` with `ER_QUERY_INTERRUPTED`.

Session `destroy()` and `end()` abort running statements before releasing session locks. Closing the client connection also aborts its running statement.
