export function helpText(version: string): string {
  return `Larness ${version}

Usage:
  larness start              Start the server in the background and wait until ready
  larness stop               Stop the background server gracefully (PM2 services keep running)
  larness restart            Stop, then start again (not available for pnpm dev instances)
  larness tui                Attach the control panel; quitting it leaves the server running
  larness status [--json]    Show a readable status summary or the machine-readable report
  larness logs [options]     Show recent logs from this data directory
  larness doctor             Run local diagnostics (non-zero on failure)
  larness unlock [--json]    List write barriers that block project writes (read-only)
  larness unlock --force     Clear them while the server is stopped
  larness --version          Print the version
  larness --help             Show this help

PM2 services (also available while the server is stopped):
  larness pm2 list           List this instance's applications and IDs
  larness pm2 stop <id|all>  Stop one or all applications in this instance
  larness pm2 restart <id|all> Restart one or all applications in this instance
  larness pm2 logs           Follow application logs until Ctrl+C
  larness pm2 monit          Open the interactive PM2 monitor

Log options:
  --lines <1-1000>           Number of lines to show (default 200)
  --daemon                   Read the background stdout/stderr log instead
  --follow, -f               Keep printing new lines until Ctrl+C

Unlock options:
  --force                    Clear write barriers; requires \`larness stop\` first
  --allow-live               Also clear a barrier whose recorded process still runs
                             (the process itself is never killed)
  --json                     Machine-readable output

Exit codes:
  0 success   1 failure   2 usage error   3 not running / no logs / no data

Environment:
  LARNESS_DATA_DIR, LARNESS_HOST, LARNESS_PORT,
  LARNESS_LOG_LEVEL, LARNESS_WEB_DIST

pnpm dev keeps the foreground Vite + source setup; quitting it stops that instance.
larness stop only stops the management server, never PM2 services or deployments.
In larness tui manage registration requests, Passkeys, browser login sessions and registered HTTPS origins.`;
}
