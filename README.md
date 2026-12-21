# CruxTv

Free live TV channels from around the world, plus a manga reader.

- **Live TV** – channels from the [iptv-org](https://github.com/iptv-org/iptv) directory. Every channel in `data.live.json` passed a live check; channels that die while you watch are hidden automatically.
- **Manga** – browse and read through the [MangaDex](https://api.mangadex.org/docs/) API.

CruxTv does not host or store any media. All channels, titles and images belong to their owners.

## Run

Needs Node 18+.

```
node server.mjs
```

Open http://localhost:8080. The small server serves the site, proxies the MangaDex API and fetches cover and page images (MangaDex blocks direct browser requests).

## Refresh the channel list

```
node build-data.mjs      # downloads the latest iptv-org data into data.json
node check-streams.mjs   # tests every stream, writes data.live.json
```
