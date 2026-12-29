// electron-builder runs this on the packaged app, before anything is made of it ("afterPack" in package.json).
// On Windows, Switchboard.exe can't be started as plain Node any more (ELECTRON_RUN_AS_NODE), nor with somebody
// else's Node options or a debugger. macOS and Linux are left out until that's been tried on a computer with them:
// changing the program there can break its signature.
exports.default = async (context) => {
  if (context.electronPlatformName !== 'win32') return
  const { FuseVersion, FuseV1Options } = await import('@electron/fuses').then((m) => m.default ?? m)
  await context.packager.addElectronFuses(context, {
    version: FuseVersion.V1,
    [FuseV1Options.RunAsNode]: false,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false
  })
}
