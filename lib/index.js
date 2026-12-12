/**
 * Host half of dsh-model-menu-collapse.
 *
 * The plugin works entirely inside the browser's model-menu DOM: it decorates
 * the shipped `MenuGroup` sections with a toggle, so the Host tree, the model
 * catalog, and the selection flow stay untouched. Nothing here provides or
 * consumes a Host service.
 */

/** Cordis plugin name, matching the package name used as the client entry id. */
export const name = 'dsh-model-menu-collapse'

/** No Host service is consumed or provided. */
export const inject = []

/**
 * Host plugin body: intentionally empty.
 *
 * @returns Nothing; the browser half owns every surface.
 */
export function apply() {}
