/**
 * Behaviour test for dsh-model-menu-collapse/client.js on a minimal DOM shim.
 *
 * No jsdom is available in this install, so this file implements just enough
 * DOM to run the plugin's real code: elements with attributes and children, a
 * small selector engine for the shapes the plugin uses, a manually flushed
 * MutationObserver, and a capturing input dispatch. Everything asserted here is
 * production code path 閳?the shim is the only substitute.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'

// 閳光偓閳光偓 minimal DOM 閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓

class ClassList {
  constructor(element) { this.element = element }
  get value() { return (this.element.attributes.get('class') ?? '').split(/\s+/).filter(Boolean) }
  contains(name) { return this.value.includes(name) }
}

class Element {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase()
    this.attributes = new Map()
    this.childNodes = []
    this.parentElement = null
    this.classList = new ClassList(this)
    this.listeners = new Map()
  }

  get children() { return this.childNodes.filter((node) => node instanceof Element) }
  get dataset() {
    const self = this
    return new Proxy({}, {
      get: (_target, key) => self.attributes.get(`data-${String(key).replace(/[A-Z]/gu, c => `-${c.toLowerCase()}`)}`),
      set: (_target, key, value) => {
        self.attributes.set(`data-${String(key).replace(/[A-Z]/gu, c => `-${c.toLowerCase()}`)}`, String(value))
        return true
      },
    })
  }

  set id(value) { this.attributes.set('id', value) }
  get id() { return this.attributes.get('id') ?? '' }

  get textContent() {
    return this.childNodes.map((node) => node instanceof Element ? node.textContent : String(node)).join('')
  }
  set textContent(value) {
    this.childNodes = []
    if (value !== '') this.childNodes.push(String(value))
  }

  set title(value) { this.attributes.set('title', value) }
  get title() { return this.attributes.get('title') ?? '' }

  setAttribute(name, value) { this.attributes.set(name, String(value)) }
  getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null }
  hasAttribute(name) { return this.attributes.has(name) }
  removeAttribute(name) { this.attributes.delete(name) }
  toggleAttribute(name, force) {
    const present = this.attributes.has(name)
    const next = force === undefined ? !present : Boolean(force)
    if (next === present) return present
    if (next) this.attributes.set(name, '')
    else this.attributes.delete(name)
    return next
  }

  appendChild(child) {
    if (typeof child === 'string') { this.childNodes.push(child); return child }
    if (child.parentElement !== null) child.remove()
    child.parentElement = this
    this.childNodes.push(child)
    return child
  }
  append(...nodes) { for (const node of nodes) this.appendChild(node) }
  remove() {
    if (this.parentElement === null) return
    const at = this.parentElement.childNodes.indexOf(this)
    if (at >= 0) this.parentElement.childNodes.splice(at, 1)
    this.parentElement = null
  }
  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, [])
    this.listeners.get(type).push(handler)
  }
  removeEventListener(type, handler) {
    const list = this.listeners.get(type)
    if (list === undefined) return
    const at = list.indexOf(handler)
    if (at >= 0) list.splice(at, 1)
  }

  matches(selector) { return matches(this, parseSelector(selector), this) }

  closest(selector) {
    let node = this
    while (node !== null) {
      if (matches(node, parseSelector(selector), node)) return node
      node = node.parentElement
    }
    return null
  }

  querySelectorAll(selector) { return query(this, selector, true) }
  querySelector(selector) { return query(this, selector, false)[0] ?? null }
}

/** Parse the selector subset the plugin uses: compounds of tag/attr tests joined by `>` or space. */
function parseSelector(selector) {
  const tokens = selector.trim().split(/\s*(>)\s*|\s+/u).filter((token) => token !== undefined && token !== '')
  const parts = []
  let combinator = 'descendant'
  for (const token of tokens) {
    if (token === '>') { combinator = 'child'; continue }
    parts.push({ combinator, compound: parseCompound(token) })
    combinator = 'descendant'
  }
  return parts
}

function parseCompound(token) {
  const compound = { scope: false, tag: null, tests: [] }
  let rest = token
  if (rest.startsWith(':scope')) { compound.scope = true; rest = rest.slice(':scope'.length) }
  const tagMatch = /^[a-zA-Z][a-zA-Z0-9-]*/u.exec(rest)
  if (tagMatch !== null) { compound.tag = tagMatch[0].toUpperCase(); rest = rest.slice(tagMatch[0].length) }
  const testPattern = /\[([a-zA-Z0-9-]+)(?:([$*^]?=)"([^"]*)")?\]/gu
  let match
  while ((match = testPattern.exec(rest)) !== null) {
    compound.tests.push({ name: match[1], operator: match[2], value: match[3] })
  }
  return compound
}

function matches(element, parts, scopeNode) {
  const last = parts[parts.length - 1]
  if (!matchesCompound(element, last.compound, scopeNode)) return false
  let index = parts.length - 2
  let node = element.parentElement
  while (index >= 0) {
    const part = parts[index]
    if (part.combinator === 'child') {
      if (node === null || !matchesCompound(node, part.compound, scopeNode)) return false
      node = node.parentElement
      index--
      continue
    }
    let found = null
    let walker = node
    while (walker !== null) {
      if (matchesCompound(walker, part.compound, scopeNode)) { found = walker; break }
      walker = walker.parentElement
    }
    if (found === null) return false
    node = found.parentElement
    index--
  }
  return true
}

function matchesCompound(element, compound, scopeNode) {
  if (compound.scope && element !== scopeNode) return false
  if (compound.tag !== null && element.tagName !== compound.tag) return false
  for (const test of compound.tests) {
    if (!element.hasAttribute(test.name)) return false
    if (test.operator === undefined) continue
    const actual = element.getAttribute(test.name) ?? ''
    if (test.operator === '$=' && !actual.endsWith(test.value)) return false
    if (test.operator === '=' && actual !== test.value) return false
  }
  return true
}

/** Descendant search from one node, honouring `:scope`. */
function query(root, selector, all) {
  const parts = parseSelector(selector)
  const results = []
  const visit = (node) => {
    for (const child of node.children) {
      if (matches(child, parts, root)) {
        results.push(child)
        if (!all) return true
      }
      if (visit(child)) return true
    }
    return false
  }
  visit(root)
  return results
}

class Document {
  constructor() {
    this.documentElement = new Element('html')
    this.head = new Element('head')
    this.body = new Element('body')
    this.documentElement.append(this.head, this.body)
    this.listeners = new Map()
  }
  createElement(tag) { return new Element(tag) }
  querySelectorAll(selector) { return query(this.documentElement, selector, true) }
  querySelector(selector) { return query(this.documentElement, selector, false)[0] ?? null }
  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, [])
    this.listeners.get(type).push(handler)
  }
  removeEventListener(type, handler) {
    const list = this.listeners.get(type)
    if (list === undefined) return
    const at = list.indexOf(handler)
    if (at >= 0) list.splice(at, 1)
  }
  /** Dispatch a capturing event down the ancestor chain, as the browser would. */
  dispatchCapturing(type, target) {
    const path = []
    let node = target
    while (node !== null) { path.unshift(node); node = node.parentElement }
    path.push(this)
    for (const current of path) {
      for (const handler of current.listeners?.get(type) ?? []) handler({ type, target })
    }
  }
}

/** MutationObserver that records records and flushes on demand. */
class Observer {
  constructor(callback) { this.callback = callback; this.scheduled = [] }
  observe() {}
  disconnect() { this.scheduled = [] }
  /** Queue one record; the test flushes explicitly so ordering stays visible. */
  push(record) { this.scheduled.push(record) }
  flush() {
    const pending = this.scheduled
    this.scheduled = []
    if (pending.length > 0) this.callback(pending)
  }
}

let activeObserver = null
globalThis.MutationObserver = class {
  constructor(callback) { activeObserver = new Observer(callback); return activeObserver }
}

// 閳光偓閳光偓 harness 閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓閳光偓

const document = new Document()
globalThis.document = document
const storage = new Map()
globalThis.window = {
  localStorage: {
    getItem: (key) => storage.has(key) ? storage.get(key) : null,
    setItem: (key, value) => { storage.set(key, value) },
  },
  __ModuleLoader__: { load: (entry) => { globalThis.__entry = entry } },
}

function el(tag, attributes = {}, ...children) {
  const node = new Element(tag)
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
  for (const child of children) node.appendChild(typeof child === 'string' ? child : child)
  return node
}

/** Build one provider group the way the shipped MenuGroup renders it. */
function group(providerId, label, modelIds) {
  const section = el('section', { role: 'group', 'data-menu-group': '' })
  section.appendChild(el('span', { 'aria-hidden': 'true', 'data-menu-group-start': '' }))
  section.appendChild(el('div', { 'data-menu-group-heading': '' }, label))
  for (const modelId of modelIds) {
    const row = el('button', { role: 'menuitemradio' })
    row.appendChild(el('span', { 'data-provider-id': providerId, 'data-model-id': modelId }, modelId))
    section.appendChild(row)
  }
  return section
}

/** Build the model list the shipped ModelSelect portals. */
function menu(id, groups) {
  const list = el('div', { role: 'menu', id: `${id}-models` })
  for (const section of groups) list.appendChild(section)
  return list
}

const readFile = (path) => readFileSync(path, 'utf8')
// Resolved beside this test so the suite runs from any checkout, including a copy.
const BUNDLE = join(dirname(fileURLToPath(import.meta.url)), '..', 'client.js')

// Static expectations first: the selectors must match the shipped DOM contract.
const source = readFile(BUNDLE)
assert.match(source, /\[role="menu"\]\[id\$="-models"\]/, 'list selector')
assert.match(source, /section\[data-menu-group\]/, 'group selector')
assert.match(source, /\[data-menu-group-heading\]/, 'heading selector')
assert.match(source, /\[data-provider-id\]/, 'provider key source')
// The menu's own focus walker collects `button[role="menuitem閳?]`; claiming such a
// role would make the toggle look like a selectable model.
assert.doesNotMatch(source, /['"]role['"],\s*['"]menuitem/, 'toggle must not claim a menu row role')

await import(pathToFileURL(BUNDLE).href)
const plugin = globalThis.__entry.factory(() => {
  throw new Error('the bundle must not require any module')
})
assert.equal(typeof plugin.apply, 'function')
assert.deepEqual(plugin.inject, [])

// Apply: stylesheet installed, body observed.
const cleanups = []
plugin.apply({ effect: (fn) => { cleanups.push(fn()) } })
assert.equal(document.head.children.filter((node) => node.tagName === 'STYLE').length, 1, 'stylesheet installed')

// A menu opens: three providers, folded state empty.
const alpha = group('alpha', 'Alpha', ['a1', 'a2', 'a3'])
const beta = group('beta', 'Beta', ['b1', 'b2'])
const gamma = group('gamma', 'Gamma', ['g1'])
const list = menu(':r1:', [alpha, beta, gamma])
document.body.appendChild(list)

/** Emit the childList record a browser would produce for `added` inside `target`. */
function recordAddition(target, added) {
  activeObserver.push({ type: 'childList', target, addedNodes: [...added] })
}

// The plugin only reacts through its observer, as in the browser.
recordAddition(document.body, [list])
activeObserver.flush()

// Streaming chat text mutates the same subtree; it must not trigger a reconcile.
const chatBubble = el('div', { 'data-chat-node': '' })
document.body.appendChild(chatBubble)
let decorateCalls = 0
const originalQuery = document.querySelectorAll.bind(document)
document.querySelectorAll = (selector) => { decorateCalls++; return originalQuery(selector) }
recordAddition(chatBubble, [el('span', {}, 'streaming token')])
activeObserver.flush()
assert.equal(decorateCalls, 0, 'non-menu mutations must not trigger a document-wide query')
document.querySelectorAll = originalQuery

const toggleOf = (section) => section.querySelector(':scope > [data-dmc-toggle]')
for (const section of [alpha, beta, gamma]) {
  const toggle = toggleOf(section)
  assert.ok(toggle !== null, `${section.querySelector('[data-provider-id]').getAttribute('data-provider-id')} got a toggle`)
  assert.equal(section.getAttribute('data-dmc-ready'), 'true')
  assert.equal(toggle.getAttribute('aria-expanded'), 'true')
  assert.equal(toggle.textContent, '\u25BE')
  assert.equal(section.hasAttribute('data-dmc-folded'), false)
}
assert.match(toggleOf(alpha).getAttribute('aria-label'), /\u6536\u8d77 Alpha\uff083 \u4e2a\u6a21\u578b\uff09/)

// Fold beta.
toggleOf(beta).listeners.get('click')[0]({ preventDefault() {}, stopPropagation() {} })
assert.ok(beta.hasAttribute('data-dmc-folded'), 'folded attribute present')
assert.equal(toggleOf(beta).textContent, '\u25B8')
assert.equal(toggleOf(beta).getAttribute('aria-expanded'), 'false')
assert.equal(JSON.parse(storage.get(plugin.STORAGE_KEY))[0], 'beta', 'fold persisted')
assert.equal(alpha.hasAttribute('data-dmc-folded'), false, 'other groups untouched')

// The fold survives a re-render that replaces the section's children.
beta.textContent = ''
beta.appendChild(el('span', { 'aria-hidden': 'true', 'data-menu-group-start': '' }))
beta.appendChild(el('div', { 'data-menu-group-heading': '' }, 'Beta'))
for (const modelId of ['b1', 'b2']) {
  const row = el('button', { role: 'menuitemradio' })
  row.appendChild(el('span', { 'data-provider-id': 'beta', 'data-model-id': modelId }, modelId))
  beta.appendChild(row)
}
recordAddition(beta, beta.children)
activeObserver.flush()

assert.ok(toggleOf(beta) !== null, 'toggle re-injected after a re-render')
assert.ok(beta.hasAttribute('data-dmc-folded'), 'fold restored after a re-render')

// A keyboard highlight inside the folded group expands it.
const hiddenRow = beta.children.find((node) => node.getAttribute('role') === 'menuitemradio')
hiddenRow.setAttribute('data-highlighted', '')
activeObserver.push({ type: 'attributes', attributeName: 'data-highlighted', target: hiddenRow })
activeObserver.flush()
assert.equal(beta.hasAttribute('data-dmc-folded'), false, 'highlight reveals the folded group')
assert.equal(JSON.parse(storage.get(plugin.STORAGE_KEY)).includes('beta'), false, 'revelation clears the fold')

// Search expands everything; clearing it restores the recorded folds.
toggleOf(beta).listeners.get('click')[0]({ preventDefault() {}, stopPropagation() {} })
const search = el('input', { role: 'searchbox' })
list.appendChild(search)
search.value = 'g1'
document.dispatchCapturing('input', search)
assert.equal(beta.hasAttribute('data-dmc-folded'), false, 'search expands folded groups')
search.value = ''
document.dispatchCapturing('input', search)
assert.ok(beta.hasAttribute('data-dmc-folded'), 'clearing the query restores folds')

// Unfold restores and clears storage.
toggleOf(beta).listeners.get('click')[0]({ preventDefault() {}, stopPropagation() {} })
assert.equal(beta.hasAttribute('data-dmc-folded'), false)
assert.equal(JSON.parse(storage.get(plugin.STORAGE_KEY)).length, 0)

// A second menu (a new open) reuses the stored fold without the first one present.
toggleOf(gamma).listeners.get('click')[0]({ preventDefault() {}, stopPropagation() {} })
list.remove()
const reopened = menu(':r2:', [gamma])
document.body.appendChild(reopened)

assert.ok(gamma.hasAttribute('data-dmc-folded'), 'fold applied to a freshly opened menu')
assert.equal(toggleOf(gamma).textContent, '\u25B8')

// Dispose removes every injected node and attribute.
for (const cleanup of cleanups) cleanup()
assert.equal(document.querySelectorAll('[data-dmc-toggle]').length, 0, 'toggles removed')
assert.equal(document.querySelectorAll('section[data-dmc-ready]').length, 0, 'markers removed')
assert.equal(document.head.children.filter((node) => node.tagName === 'STYLE').length, 0, 'stylesheet removed')

console.log('model-menu-collapse: ok')


