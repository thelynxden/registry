# den.lynxlang.dev

The package registry of the [Lynx programming language](https://github.com/thelynxden/lynx): a website to find packages, and the server that `den add` and `den publish` talk to. Built with Next.js, TypeScript and Tailwind CSS.

```sh
npm install
npm run dev     # http://localhost:3000, with a database in .data/ and a sign-in that needs no GitHub
npm test
npm run build
```

To try it with Den, set `LYNX_REGISTRY=http://localhost:3000/registry` and `LYNX_REGISTRY_TOKEN` to a token from the account page.

- `src/app/registry/`: the protocol, described in [Registry.md](https://github.com/thelynxden/lynx/blob/main/docs/Registry.md)
- `src/lib/archive.ts`: what an uploaded package must look like
- `src/lib/registry.ts`: users, tokens, packages and search
- `schema.sql`: the Postgres tables, created at the first request

## Hosting

It runs anywhere with Node.js 22 or newer and Postgres: on a server of your own with [Pterodactyl](deploy/pterodactyl/README.md), or on Vercel with a database such as Neon. Set the variables in `.env.example`. `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` come from a GitHub OAuth app whose callback URL is `https://den.lynxlang.dev/auth/callback`.

Archives are kept in the database. They have at most 4 MB, because Vercel accepts no larger uploads. Move them to object storage when the database gets large.

Sessions and tokens are stored only as hashes. To remove a harmful package, delete its rows from `versions`, `owners` and `packages`, in that order.
