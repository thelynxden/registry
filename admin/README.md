# den-admin

Runs [den.lynxlang.dev](https://den.lynxlang.dev) from the command line: verified badges, accounts, packages, teams and the front page. It needs Node.js 22.18 or newer.

```sh
git clone https://github.com/thelynxden/registry
cd registry/admin
npm install
npm run setup
```

Setup opens the browser. Sign in with the GitHub account of a maintainer, compare the code, and approve. After that, `den-admin` works in every folder.

```sh
den-admin                              # every command
den-admin status
den-admin verify ada                   # the badge
den-admin create-token team:lynx CI    # to publish as Lynx Team
den-admin remove bad-package           # asks first
```

Only the people in [maintainers.ts](../src/data/maintainers.ts) can approve a setup. The sign-in ends after 90 days, or when you sign the computer out on the site. It is kept in `~/.lynx/admin.json`; whoever has that file can change everything on the site.

Every change is recorded: `den-admin log`.
