export type ChoiceOption = {
  value: string
  label: string
  disabled?: boolean
  subitems?: ChoiceOption[]
}

export function choiceLabels(options: ChoiceOption[], selected: string[], collapse = false, prefix = ''): string[] {
  return options.flatMap(option => {
    const path = prefix ? `${prefix} › ${option.label}` : option.label
    const labels = selected.includes(option.value) ? [path] : []
    if (collapse && labels.length) return labels
    return labels.concat(choiceLabels(option.subitems ?? [], selected, collapse, path))
  })
}

export function initialBranches(options: ChoiceOption[], selected: string[]) {
  const expanded = new Set<string>()
  function visit(option: ChoiceOption): boolean {
    const children = option.subitems ?? []
    const hasSelectedChild = children.map(visit).some(Boolean)
    if (hasSelectedChild) expanded.add(option.value)
    return hasSelectedChild || selected.includes(option.value)
  }
  options.forEach(visit)
  return expanded
}

export function branchSelection(options: ChoiceOption[], values: string[], toggle?: string) {
  const previous = new Set(values)
  const selected: string[] = []
  const partial = new Set<string>()
  const expand = new Set<string>()

  function visit(option: ChoiceOption, inherited?: boolean, disabled = false, opening = false): boolean | 'mixed' | undefined {
    const checked = previous.has(option.value)
    if (disabled || option.disabled) {
      if (checked) selected.push(option.value)
      for (const child of option.subitems ?? []) visit(child, undefined, true)
      return
    }

    const next = option.value === toggle ? !checked : inherited
    const openBranch = opening || (option.value === toggle && !checked)
    if (openBranch && option.subitems?.length) expand.add(option.value)
    const states = (option.subitems ?? [])
      .map(child => visit(child, next ?? (checked || undefined), false, openBranch))
      .filter(state => state !== undefined)
    let state: boolean | 'mixed' = next ?? checked
    if (states.length) {
      if (states.every(value => value === true)) state = true
      else if (states.every(value => value === false)) state = false
      else state = 'mixed'
    }
    if (state === true) selected.push(option.value)
    if (state === 'mixed') partial.add(option.value)
    return state
  }

  options.forEach(option => visit(option))
  return { selected, partial, expand }
}
