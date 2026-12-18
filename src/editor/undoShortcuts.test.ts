import { describe, expect, it } from 'vitest'
import { isTextField, undoCommand } from './undoShortcuts.ts'

const key = (
  k: string,
  mods: Partial<Record<'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey', boolean>> = {},
) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
})

describe('undoCommand', () => {
  it('maps the usual shortcuts', () => {
    expect(undoCommand(key('z', { ctrlKey: true }))).toBe('undo')
    expect(undoCommand(key('z', { metaKey: true }))).toBe('undo')
    expect(undoCommand(key('Z', { metaKey: true, shiftKey: true }))).toBe('redo')
    expect(undoCommand(key('y', { ctrlKey: true }))).toBe('redo')
  })

  it('ignores other keys and combinations', () => {
    expect(undoCommand(key('z'))).toBeNull()
    expect(undoCommand(key('z', { ctrlKey: true, altKey: true }))).toBeNull()
    expect(undoCommand(key('y', { metaKey: true }))).toBeNull()
    expect(undoCommand(key('x', { ctrlKey: true }))).toBeNull()
  })
})

describe('isTextField', () => {
  it('treats text inputs, text areas and selects as fields with their own undo', () => {
    const text = document.createElement('input')
    const checkbox = Object.assign(document.createElement('input'), { type: 'checkbox' })
    expect(isTextField(text)).toBe(true)
    expect(isTextField(document.createElement('textarea'))).toBe(true)
    expect(isTextField(document.createElement('select'))).toBe(true)
    expect(isTextField(checkbox)).toBe(false)
    expect(isTextField(document.createElement('div'))).toBe(false)
    expect(isTextField(null)).toBe(false)
  })
})
