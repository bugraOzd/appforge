import { chartWidget } from './widgets/chart/index.ts'
import { detailWidget } from './widgets/detail/index.ts'
import { filterWidget } from './widgets/filter/index.ts'
import { metricWidget } from './widgets/metric/index.ts'
import { pivotWidget } from './widgets/pivot/index.ts'
import { rangeWidget } from './widgets/range/index.ts'
import { searchWidget } from './widgets/search/index.ts'
import { tableWidget } from './widgets/table/index.ts'
import type { RegisteredWidget } from './widgetTypes.ts'

/**
 * Every widget type the runtime can render, keyed by the document's widget
 * `type`. To add a widget, add one entry here. Document validation, the
 * editor palette and the property panel read this map.
 */
export const registry: Readonly<Record<string, RegisteredWidget>> = {
  filter: filterWidget,
  table: tableWidget,
  chart: chartWidget,
  detail: detailWidget,
  metric: metricWidget,
  search: searchWidget,
  range: rangeWidget,
  pivot: pivotWidget,
}
