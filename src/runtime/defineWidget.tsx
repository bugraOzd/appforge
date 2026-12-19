import { useMemo, type ComponentType } from 'react'
import type { z } from 'zod'
import type { VariableType } from '../schema/index.ts'
import type {
  FilterSuggestion,
  HostedWidgetProps,
  RegisteredWidget,
  WidgetComponentProps,
} from './widgetTypes.ts'

interface WidgetDefinition<S extends z.ZodType<Record<string, unknown>>> {
  label: string
  propsSchema: S
  defaultProps: () => NoInfer<z.output<S>>
  component: ComponentType<WidgetComponentProps<NoInfer<z.output<S>>>>
  defaultSize: { w: number; h: number }
  reads: Readonly<Record<string, VariableType>>
  writes: Readonly<Record<string, VariableType>>
  /** Data widgets: whether the widget reads a `filters` list. */
  filterable?: boolean
  suggestVariableName?: (slot: string, props: NoInfer<z.output<S>>) => string | undefined
  suggestFilter?: (slot: string, props: NoInfer<z.output<S>>) => FilterSuggestion | undefined
}

/**
 * Turns a typed widget definition into a registry entry. The returned
 * component parses the raw document props with the widget's own schema, so
 * the widget always receives typed, validated props.
 */
export function defineWidget<S extends z.ZodType<Record<string, unknown>>>(
  definition: WidgetDefinition<S>,
): RegisteredWidget {
  const { component: Widget, propsSchema } = definition
  function Component({ props, ...rest }: HostedWidgetProps) {
    const parsed = useMemo(() => propsSchema.parse(props), [props])
    return <Widget {...rest} props={parsed} />
  }
  Component.displayName = `Widget(${definition.label})`
  return {
    label: definition.label,
    propsSchema,
    defaultProps: definition.defaultProps,
    defaultSize: definition.defaultSize,
    reads: definition.reads,
    writes: definition.writes,
    ...(definition.filterable === true && { filterable: true }),
    Component,
    ...(definition.suggestVariableName && {
      suggestVariableName: (slot: string, raw: Readonly<Record<string, unknown>>) => {
        const parsed = propsSchema.safeParse(raw)
        return parsed.success ? definition.suggestVariableName?.(slot, parsed.data) : undefined
      },
    }),
    ...(definition.suggestFilter && {
      suggestFilter: (slot: string, raw: Readonly<Record<string, unknown>>) => {
        const parsed = propsSchema.safeParse(raw)
        return parsed.success ? definition.suggestFilter?.(slot, parsed.data) : undefined
      },
    }),
  }
}
