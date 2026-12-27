# den.lynxlang.dev

The package registry of the [Lynx programming language](https://github.com/thelynxden/lynx): a website to find packages, and the server that `den add` and `den publish` talk to. Built with Next.js, TypeScript and Tailwind CSS.

```sh
npm install
npm run dev     # http://localhost:3000, with a database in .data/ and a sign-in that needs no GitHub
npm test
npm run build
```

To try it with Den, set `LYNX_REGISTRY=http://localhost:3000/registry` and run `den login`. `DEV_MAINTAINERS=name` makes a test account a maintainer; it does nothing in production.

- `src/app/registry/`: the protocol, described in [Registry.md](https://github.com/thelynxden/lynx/blob/main/docs/Registry.md)
- `src/lib/archive.ts`: what an uploaded package must look like
- `src/lib/accounts.ts`: people, teams, tokens and signing in; `src/lib/packages.ts`: publishing, lists and search
- `src/lib/admin.ts`: what maintainers can do, through the command line tool in [admin/](admin/README.md)
- `src/data/maintainers.ts`: who the maintainers are
- `schema.sql`: the Postgres tables, created at the first request

## Hosting

It runs anywhere with Node.js 22 or newer and Postgres: on a server of your own with [Pterodactyl](deploy/pterodactyl/README.md), or on Vercel with a database such as Neon. Set the variables in `.env.example`. `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` come from a GitHub OAuth app whose callback URL is `https://den.lynxlang.dev/auth/callback`.

Archives are kept in the database. They have at most 4 MB, because Vercel accepts no larger uploads. Move them to object storage when the database gets large.

Sessions and tokens are stored only as hashes. To remove a harmful package, run `den-admin remove <package>`. The tables are brought up to date when the site starts.
