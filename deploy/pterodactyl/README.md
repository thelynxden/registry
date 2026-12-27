# Hosting on Pterodactyl

Two servers in the panel, the site and its database, and a Cloudflare Tunnel in front. Both servers listen only on Docker's internal address, `172.18.0.1` by default, so neither is open to the internet. `ip -4 addr show pterodactyl0` on the machine shows the address if yours differs.

1. **Allocations.** Admin, Nodes, your node, Allocation: add IP `172.18.0.1` with the ports `25571` (site) and `25572` (database).
2. **Database.** Import [the Postgres 17 egg](https://github.com/pterodactyl/application-eggs/tree/main/database/sql/postgres) and create a server with it: allocation `172.18.0.1:25572`, 1024 MB of memory, 10 GB of disk. Set the superuser name to `lynx` and a random password of 20 letters and digits. Start it.
3. **GitHub sign-in.** Create an OAuth app in the organization's settings, with the callback `https://den.lynxlang.dev/auth/callback`.
4. **Site.** Import `egg-lynx-registry.json` from this directory and create a server with it: allocation `172.18.0.1:25571`, 2048 MB of memory, 5 GB of disk. The database address is `postgres://lynx:PASSWORD@172.18.0.1:25572/postgres`. Start it; the first start builds the site.
5. **Tunnel.** In Cloudflare Zero Trust, create a tunnel, run the command it gives you on the machine, and add the public hostname `den.lynxlang.dev` with the service `http://172.18.0.1:25571`.
6. **Backups.** Every published package is in the database. Make a dump every day, and copy it to another machine:

   ```sh
   docker exec DATABASE-SERVER-UUID sh -c 'pg_dump -h 127.0.0.1 -p 25572 postgres' | gzip > registry-$(date +%F).sql.gz
   ```

The site updates itself from GitHub at every start, unless `AUTO_UPDATE` is `0`.
