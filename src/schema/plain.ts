import type { z } from 'zod'
import type { VariableType } from './document.ts'

/** `filterField` -> `Filter field`. */
export function humanize(key: string): string {
  const words = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

const typeNouns: Record<string, string> = {
  string: 'text',
  number: 'a number',
  int: 'a whole number',
  boolean: 'true or false',
  array: 'a list',
  object: 'a group of settings',
  record: 'a group of settings',
  null: 'empty',
}

/** What a variable of this type holds, for messages: "text" or "a row". */
export function variableNoun(type: VariableType): string {
  return { string: 'text', list: 'a list of texts', range: 'a range', row: 'a row' }[type]
}

function quoteList(values: readonly unknown[]): string {
  return values.map((value) => JSON.stringify(value)).join(', ')
}

/**
 * Turns a zod issue into a plain-language phrase about `subject`, such as
 * `the setting "Columns" should be a list`. Issue kinds without a mapping
 * keep zod's own message.
 */
export function plainIssue(issue: z.core.$ZodIssue, subject: string): string {
  switch (issue.code) {
    case 'invalid_type':
      return issue.input === undefined
        ? `${subject} is missing`
        : `${subject} should be ${typeNouns[issue.expected] ?? issue.expected}`
    case 'invalid_value':
      return issue.values.length === 1
        ? `${subject} must be ${quoteList(issue.values)}`
        : `${subject} must be one of ${quoteList(issue.values)}`
    case 'invalid_union':
      return `${subject} is not one of the allowed choices`
    case 'unrecognized_keys':
      return `unknown ${issue.keys.length === 1 ? 'entry' : 'entries'} ${quoteList(issue.keys)} in ${subject}`
    case 'too_small':
      if (issue.origin === 'string') return `${subject} must not be empty`
      if (issue.origin === 'array')
        return `${subject} needs at least ${String(issue.minimum)} item(s)`
      return `${subject} must be at least ${String(issue.minimum)}`
    case 'custom':
      // Custom issues carry a message written for users already.
      return issue.message
    default:
      return `${subject}: ${issue.message}`
  }
}
