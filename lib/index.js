/**
 * 深海鲸鱼娘 · host half.
 *
 * All of the visible work happens in the browser bundle (`./client`), which the
 * DSH client-module system serves because package.json declares
 * `dsh.client.platform = "web"`. This half only needs to be a valid Cordis
 * plugin so the Loader has a row to scan; keeping it empty means the theme is
 * a pure client-side layer and cannot affect the agent, tools, or sessions.
 */
export const name = 'dsh-whale-maid'

export function apply() {
  // Intentionally empty. See lib/client.js.
}

export default { name, apply }
