/**
 * Browser half of dsh-model-menu-collapse.
 *
 * The composer's model menu renders one `MenuGroup` (`section[data-menu-group]`)
 * per provider, and a catalog with twenty-eight providers means scrolling past
 * hundreds of rows to reach the one vendor you want. This decorates each of
 * those sections with a collapse toggle pinned to its heading, so a provider
 * folds down to a single line.
 *
 * Implementation is deliberately DOM-side rather than a slot takeover: the
 * shipped `ModelSelect` owns selection, search ranking, keyboard navigation and
 * the pending-selection spinner, and re-implementing it to add one button would
 * fork all of that. Decorating keeps the menu's own behavior intact.
 *
 * Three interactions have to stay coherent with the menu's React state, and all
 * three are handled without touching it:
 *
 * - The menu moves its highlight with `data-highlighted` on the active row
 *   (search mode drives it from `visibleModels`, so a hidden row can still be
 *   highlighted). A highlight landing inside a folded group expands that group,
 *   which is also what makes Enter unambiguous.
 * - Typing a query filters rows React-side; a folded group would hide matches
 *   the user just searched for, so a non-empty query expands everything and
 *   clearing it restores what the user folded.
 * - `MenuGroup` re-renders replace children, so the injected node is
 *   reconciled from a MutationObserver rather than assumed stable.
 *
 * Hand-written bundle: the client module table seeds no dependency this needs,
 * so the factory requires nothing at all.
 */

const ID = 'dsh-model-menu-collapse'

/** Storage key holding the folded provider ids. */
const STORAGE_KEY = 'dsh-model-menu-collapse:folded'

/** Rows live under a `role="menu"` list whose React id ends in `-models`. */
const LIST_SELECTOR = '[role="menu"][id$="-models"]'
/** One provider's group section. */
const GROUP_SELECTOR = ':scope > section[data-menu-group]'
/** The provider label. */
const HEADING_SELECTOR = ':scope > [data-menu-group-heading]'

const CSS = `
/* 折叠按钮钉在标题行右侧：section 已经是 position: relative，标题行高固定
   （padding 4 + 2 + line-height 16 = 22px），所以不用测量、也不会随行数变化。 */
section[data-dmc-ready='true'] > [data-dmc-toggle] {
  position: absolute;
  top: 3px;
  right: 4px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 16px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-sm, 4px);
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #8f959e);
  font: inherit;
  font-size: 10px;
  line-height: 1;
  cursor: pointer;
}
section[data-dmc-ready='true'] > [data-dmc-toggle]:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-secondary, #6b7280);
}
section[data-dmc-ready='true'] > [data-dmc-toggle]:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 1px;
}
/* 标题让出右侧位置给按钮，长厂商名不压到它下面。 */
section[data-dmc-ready='true'] > [data-menu-group-heading] {
  padding-right: 26px;
}
/* 折叠：只留 start 标记与标题行，模型按钮整批不参与布局。
   ⚠️ 选择器是**存在性** [data-dmc-folded]，不是 [data-dmc-folded='true']：
   toggleAttribute 写的是空串，带值的比较永远匹配不到（这条写错等于开关完全
   无效，且不报错）。
   ⚠️ 用 display: none 而不是 visibility：后者会把行高留在滚动列表里，
   折叠就省不下任何滚动距离，而那正是这个开关的全部意义。 */
section[data-dmc-folded] > :not([data-menu-group-start]):not([data-menu-group-heading]):not([data-dmc-toggle]) {
  display: none !important;
}
`

/**
 * Read the folded provider ids.
 * @returns the ids, or an empty set when storage is unavailable or malformed.
 */
function readFolded() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === null) return new Set()
    const parsed = JSON.parse(raw)
    return new Set(Array.isArray(parsed) ? parsed.filter(id => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}

/**
 * Persist the folded provider ids, ignoring storage failures (private mode, quota).
 * @param folded - the ids to store.
 */
function writeFolded(folded) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...folded]))
  } catch {
    // A menu toggle is not worth surfacing a storage error for.
  }
}

/**
 * Resolve the provider id a group section belongs to.
 *
 * Every model label carries `data-provider-id` (the shipped `ModelSelect` sets it
 * on the label wrapper), so the first one inside the section names the provider
 * without depending on the localized heading text.
 * @param section - one provider group.
 * @param heading - its heading element.
 * @returns a stable key for the folded set.
 */
function providerKeyOf(section, heading) {
  const labeled = section.querySelector('[data-provider-id]')
  const id = labeled?.getAttribute('data-provider-id')
  if (typeof id === 'string' && id.length > 0) return id
  // Fallback for a group whose rows are labelled by a plugin: the visible name is
  // still stable within one catalog.
  return `name:${(heading.textContent ?? '').trim()}`
}

window.__ModuleLoader__.load({
  id: ID,
  factory: () => {
    /** Provider ids the user folded; shared by every menu instance. */
    let folded = readFolded()
    /** Whether a search query is currently expanding everything. */
    let searching = false
    /** Guards the observer against reacting to its own DOM writes. */
    let reconciling = false

    /** Stylesheet installed once at apply time. */
    let styleElement = null

    /**
     * Apply the fold state to one section and label its toggle.
     * @param section - provider group.
     * @param toggle - its injected button.
     * @param key - provider key.
     * @param count - models currently rendered in the group.
     */
    function paint(section, toggle, key, count) {
      const isFolded = folded.has(key) && !searching
      // `toggleAttribute` and `setAttribute` are no-ops when the value already
      // matches; `textContent` is not — assigning it replaces the text node every
      // time, which is a childList mutation the observer would answer with another
      // decorate pass. Compare before writing.
      const caret = isFolded ? '\u25B8' : '\u25BE'
      if (toggle.textContent !== caret) toggle.textContent = caret
      section.toggleAttribute('data-dmc-folded', isFolded)
      toggle.setAttribute('aria-expanded', isFolded ? 'false' : 'true')
      const label = (section.querySelector(HEADING_SELECTOR)?.textContent ?? '').trim()
      const action = isFolded ? '展开' : '收起'
      const title = `${action} ${label}（${count} 个模型）`
      if (toggle.getAttribute('aria-label') !== title) toggle.setAttribute('aria-label', title)
      if (toggle.title !== title) toggle.title = title
    }

    /**
     * Fold or unfold one group, persisting the choice.
     * @param section - provider group.
     * @param key - provider key.
     */
    function toggleGroup(section, key) {
      if (folded.has(key)) folded.delete(key)
      else folded.add(key)
      writeFolded(folded)
      decorate(section)
    }

    /**
     * Count the model rows a group currently renders.
     * @param section - provider group.
     * @returns row count.
     */
    function rowCount(section) {
      return section.querySelectorAll(':scope > button[role="menuitemradio"]').length
    }

    /**
     * Ensure one section carries a toggle reflecting the current fold state.
     * Idempotent: re-running after a React re-render repairs a lost node.
     * @param section - provider group.
     */
    function decorate(section) {
      const heading = section.querySelector(HEADING_SELECTOR)
      if (heading === null) return
      const key = providerKeyOf(section, heading)
      let toggle = section.querySelector(':scope > [data-dmc-toggle]')
      if (toggle === null) {
        toggle = document.createElement('button')
        toggle.type = 'button'
        toggle.setAttribute('data-dmc-toggle', '')
        // ⚠️ No role="menuitem": the menu's own focus walker collects
        // `button[role="menuitem"]` / `[role="menuitemradio"]` / `[role="switch"]`
        // and would treat this row as a selectable model.
        toggle.addEventListener('click', (event) => {
          event.preventDefault()
          event.stopPropagation()
          toggleGroup(section, key)
        })
        section.appendChild(toggle)
      }
      section.setAttribute('data-dmc-ready', 'true')
      paint(section, toggle, key, rowCount(section))
    }

    /**
     * Decorate every provider group inside one menu list.
     * @param list - the `[role="menu"]` model list.
     */
    function decorateList(list) {
      for (const section of list.querySelectorAll(GROUP_SELECTOR)) decorate(section)
    }

    /**
     * Decorate every model list currently in the document.
     * @returns the lists found.
     */
    function decorateAll() {
      const lists = document.querySelectorAll(LIST_SELECTOR)
      for (const list of lists) decorateList(list)
      return lists
    }

    /**
     * Repaint every decorated group after a global state change.
     */
    function repaintAll() {
      for (const section of document.querySelectorAll(`${LIST_SELECTOR} section[data-menu-group][data-dmc-ready='true']`)) {
        const toggle = section.querySelector(':scope > [data-dmc-toggle]')
        const heading = section.querySelector(HEADING_SELECTOR)
        if (toggle === null || heading === null) continue
        paint(section, toggle, providerKeyOf(section, heading), rowCount(section))
      }
    }

    /**
     * Expand the group owning `row` so a keyboard highlight is never invisible.
     * @param row - a model row, highlighted or about to be.
     */
    function revealRow(row) {
      const section = row.closest('section[data-menu-group]')
      if (section === null || !section.hasAttribute('data-dmc-folded')) return
      const heading = section.querySelector(HEADING_SELECTOR)
      if (heading === null) return
      const key = providerKeyOf(section, heading)
      folded.delete(key)
      writeFolded(folded)
      const toggle = section.querySelector(':scope > [data-dmc-toggle]')
      if (toggle !== null) paint(section, toggle, key, rowCount(section))
    }

    /**
     * Track the search box so a query expands everything and clearing it restores folds.
     * @param event - an input event from the menu subtree.
     */
    function onMenuInput(event) {
      const target = event.target
      // Duck-typed rather than `instanceof HTMLInputElement`: the plugin must not
      // depend on which of the three input elements the shell polyfills.
      if (typeof target?.getAttribute !== 'function' || target.tagName !== 'INPUT') return
      if (target.getAttribute('role') !== 'searchbox') return
      const next = (target.value ?? '').trim().length > 0
      if (next === searching) return
      searching = next
      repaintAll()
    }

    /**
     * Whether one mutation record can concern a model menu.
     *
     * The observer watches the whole body subtree, and an assistant reply streams
     * text into that subtree many times a second. Reconciling on every chunk would
     * run a document-wide query per frame for a menu that is usually closed, so
     * each record is filtered first: a target inside a list, or an inserted subtree
     * that is or contains one (the menu mounts by portal into the body).
     * @param record - one mutation record.
     * @returns true when the record may have added or replaced menu structure.
     */
    function touchesMenu(record) {
      const target = record.target
      if (typeof target?.closest === 'function' && target.closest(LIST_SELECTOR) !== null) return true
      for (const node of record.addedNodes ?? []) {
        if (typeof node?.matches !== 'function') continue
        if (node.matches(LIST_SELECTOR) || node.matches('section[data-menu-group]')) return true
        if (typeof node.querySelector === 'function'
          && (node.querySelector(LIST_SELECTOR) !== null || node.querySelector('section[data-menu-group]') !== null)) return true
      }
      return false
    }

    /**
     * React to menu DOM changes: new lists, re-rendered groups, moving highlight.
     * @param records - mutation records from the observer.
     */
    function onMutations(records) {
      let structureChanged = false
      for (const record of records) {
        if (record.type === 'attributes') {
          // `data-highlighted` landing inside a folded group must expand it.
          const target = record.target
          if (record.attributeName === 'data-highlighted'
            && typeof target?.hasAttribute === 'function'
            && target.hasAttribute('data-highlighted')) {
            revealRow(target)
          }
          continue
        }
        if (!structureChanged && touchesMenu(record)) structureChanged = true
      }
      if (!structureChanged) return
      // Our own appendChild is a mutation; guard against re-entering while we patch.
      if (reconciling) return
      reconciling = true
      try {
        decorateAll()
      } finally {
        reconciling = false
      }
    }

    /**
     * Client plugin body: install the stylesheet and start watching for menus.
     * @param ctx - client root context.
     */
    function apply(ctx) {
      if (typeof document === 'undefined') return
      styleElement = document.createElement('style')
      styleElement.setAttribute('data-dsh-plugin', ID)
      styleElement.textContent = CSS
      document.head.appendChild(styleElement)

      const observer = new MutationObserver(onMutations)
      const observeTarget = () => {
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['data-highlighted'],
        })
        document.addEventListener('input', onMenuInput, true)
        decorateAll()
      }
      if (document.body === null) {
        // Boot can run before the shell mounts its body content.
        document.addEventListener('DOMContentLoaded', observeTarget, { once: true })
      } else {
        observeTarget()
      }

      ctx.effect(() => () => {
        observer.disconnect()
        document.removeEventListener('input', onMenuInput, true)
        document.removeEventListener('DOMContentLoaded', observeTarget)
        styleElement?.remove()
        styleElement = null
        for (const toggle of document.querySelectorAll('[data-dmc-toggle]')) toggle.remove()
        for (const section of document.querySelectorAll('section[data-dmc-ready]')) {
          section.removeAttribute('data-dmc-ready')
          section.removeAttribute('data-dmc-folded')
        }
      }, 'dsh-model-menu-collapse: menus')
    }

    /** Exports in the shape the client module loader materializes. */
    const module = { exports: {} }
    module.exports = { apply, inject: [], ID, STORAGE_KEY }
    return module.exports
  },
})
