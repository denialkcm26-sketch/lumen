// Runs after the app is packed, before the installers are made.
// 1. Widevine VMP signing through castLabs EVS, so DRM services (Netflix, HBO Max, Prime Video) can play inside Lumen.
//    Needs EVS_ACCOUNT_NAME and EVS_PASSWD (GitHub secrets). Without them the build still works, without VMP.
//    Order matters: on macOS VMP signing must come before code signing.
// 2. Ad-hoc code signing on macOS, so Apple-chip Macs don't report the downloaded app as "damaged".
const { execFileSync } = require('child_process');
const path = require('path');

function vmpSign(dir) {
  if (!process.env.EVS_ACCOUNT_NAME || !process.env.EVS_PASSWD) {
    console.log('  • VMP signing skipped: EVS_ACCOUNT_NAME / EVS_PASSWD not set');
    return;
  }
  const py = process.platform === 'win32' ? 'python' : 'python3';
  try {
    execFileSync(py, ['-m', 'castlabs_evs.vmp', '--no-ask', 'sign-pkg', dir], { stdio: 'inherit' });
    execFileSync(py, ['-m', 'castlabs_evs.vmp', '--no-ask', 'verify-pkg', dir], { stdio: 'inherit' });
  } catch (e) {
    console.warn('  • VMP signing failed, continuing without it:', e.message);
  }
}

exports.default = async function afterPack(context) {
  const platform = context.electronPlatformName;
  if (platform === 'darwin') {
    vmpSign(context.appOutDir);
    const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
    execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
    execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
  } else if (platform === 'win32') {
    vmpSign(context.appOutDir); // Windows builds aren't code-signed yet, so VMP signing can run now
  }
};
