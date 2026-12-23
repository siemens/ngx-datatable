# Column Modes

Column modes allow you to have a variety of different ways to apply column width distribution
to the columns. The table comes with 4 modes; `standard`, `flex`, `force`, `grid`.

## Standard

Columns are distributed given the width's defined in the column options.

{{ datatable_example('src/app/columns/fixed-column.component.ts', 'fixed-column', '400px') }}

## Flex

Flex mode distributes the width's grow factor relative to other columns.
It works the same as the [flex-grow API](http =//www.w3.org/TR/css3-flexbox/) in CSS.
Basically it takes any available extra width and distribute it proportionally
according to each column's `flexGrow` value.

Flex is **not** suggested for when using `scrollH`.

{{ datatable_example('src/app/columns/flex-column.component.ts', 'flex-column', '400px') }}

## Force

Force mode forces the widths of the columns to distribute equally but overflowing when
the min-width of each column is reached. The rules are:

- If combined widths are less than the total width of the grid,
  proportion the widths given the min / max / normal widths to fill the width.

- If the combined widths, exceed the total width of the grid, use the standard widths.

- If a column is resized, it should always use that width.

- The proportional widths should never fall below min size if specified.

- If the grid starts off small but then becomes greater than the size ( + / - )
  the width should use the original width; not the newly proportioned widths.

Force is usually the ideal column distribution method when columns do not need
to be a fixed sized.

{{ datatable_example('src/app/columns/force-column.component.ts', 'force-column', '400px') }}

## Grid

Grid mode sizes the columns like CSS grid tracks. The rules are:

- A column `width` is either a number or `px` string (fixed size) or an `fr` string
  (a share of the space left after all fixed columns), e.g. `width="1fr"` or `[width]="'2fr'"`.
  In the other column modes, `fr` widths are not supported and the default column width is used instead.

- `minWidth` is always in pixels and is respected by every column.

- `maxWidth` is **not** supported, because CSS grid has no equivalent. It is ignored,
  including when resizing a column.

- When a column is resized, all `fr` columns are updated to the `fr` value matching
  their current pixel width, so the distribution of the other columns does not change.
  Columns using `px` keep their size, except for the resized column which uses the new size.
  The `resize` event reports the width in pixels of the resized column. The other `fr` columns
  change as well, so the event alone does not describe the layout of all columns.

- A resized column can only grow as far as the other `fr` columns can shrink down to their
  `minWidth` (or `20px` if they have none), so no column collapses while resizing.
  This applies to `px` and `fr` columns, and a resized `fr` column also keeps at least `20px`.
  A resized column never has to shrink below its width before the resize, even if the `px`
  columns already overflow the table. If there are no other `fr` columns, a `px` column keeps
  the requested size, and the only `fr` column always fills the remaining space.

- Fractions that add up to less than `1` are scaled, so the columns always fill the table.

{{ datatable_example('src/app/columns/grid-column.component.ts', 'grid-column', '400px') }}
