# Swillam Extensions

Paperback (0.9) extensions by Swillam.

## Available Extensions

### Kavita

Client extension to read a self-hosted [Kavita](https://www.kavitareader.com) library in Paperback.

- Discover sections: on deck, latest updates, recently added, genres and tags, your libraries and your Kavita smart filters (each can be hidden)
- Search by title, genre, tag and people with include/exclude filters, plus library, publication status and read state, and several sort orders
- Chapters and pages served directly from your Kavita server
- Reading progress synced both ways (last read chapter, mark read/unread)
- Want to Read and your collections as Paperback library collections
- Series updates checked in batches

> [!NOTE]
> Tested with Kavita 0.9. Kavita 0.8 or newer is recommended (Test Connection tells you if your server is older). See the [changelog](CHANGELOG.md).

#### Setup

In the extension settings, enter:

- the URL of your Kavita server (for example `http://192.168.1.10:5000`; the `/api` suffix, and `http://` or `https://` when missing, are added automatically)
- your Kavita API key (Kavita: _User Settings → Account → API Key_)

## Installation

Add this repository to Paperback by visiting the [installation page][installation-webpage].

## Development

Node.js 24 or newer is needed.

```bash
npm ci
npm run dev    # serve the extensions with live reload
npm test       # tsc, eslint, prettier and bundle, same as the CI
```

## License

See [LICENSE](LICENSE).

[installation-webpage]: https://swillam.github.io/Paperback_extension/0.9/stable
