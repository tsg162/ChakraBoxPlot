---
name: Restart server
description: Restart the local Chakra Box Plot app server using the project-approved restart script. Use whenever the app, server, dev server, demo server, local URL, port conflict, or browser verification workflow needs the server started, restarted, relaunched, recovered, or verified.
---

# Restart server

Always use the project restart script from the repository root:

```bash
./restart-server.sh
```

Do not start the app with `npm run dev`, `node scripts/serve-demo.mjs`, Vite, Python HTTP servers, `npx serve`, or any alternate port. The restart script owns the port cleanup, browser-safety checks, detached launch, local URL output, PID file, and log file.

Use the printed `Local URL` for browser checks. If the script fails, inspect the log path it prints or the error output, then fix the underlying issue and run `./restart-server.sh` again.
