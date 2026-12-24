// Switchboard comes in two editions, built from the same code:
//
//   Switchboard       everything
//   Switchboard Lite  everything but the games, which are the room and the office
//
// `npm run build` makes the first and `npm run build:lite` the second. What only one of them has
// sits behind LITE, so the other one is built without it.

declare global {
  /** Set by electron.vite.config.ts. */
  const __LITE__: boolean
}

export const LITE: boolean = __LITE__

export const APP_NAME = LITE ? 'Switchboard Lite' : 'Switchboard'

/**
 * How Windows tells apps apart. It has to be the installer's appId (package.json and
 * electron-builder.lite.cjs): Windows takes the taskbar icon and the name on notifications from the
 * shortcut with this ID.
 */
export const APP_ID = LITE ? 'io.github.squishylemon.switchboard.lite' : 'io.github.squishylemon.switchboard'

/** Each edition has its own GitHub releases: v0.3.0 and lite-v0.3.0. */
export const TAG_PREFIX = LITE ? 'lite-v' : 'v'
