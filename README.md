# Check directory listings

A GitHub Action that checks the pages where directories list your product. It tells you which listings still link to you, which links are followed, and opens an issue when a listing is gone. Made by [Buscano](https://buscano.com), a free weekly launch board with a checklist of directories.

![The job summary of the action: a table with each directory, the state of the listing and the kind of link.](assets/summary.png)

## Use

```yaml
name: Directory listings
on:
  schedule:
    - cron: "41 6 * * 1"
  workflow_dispatch:
permissions:
  issues: write
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: zhom/buscano-listings-action@v1
        with:
          domain: acme.com
          listings: |
            https://www.saashub.com/acme
            https://alternativeto.net/software/acme/about/
```

If you launched on Buscano, the proof wall of your launch already has the domain and the listings. Then one line is enough:

```yaml
      - uses: zhom/buscano-listings-action@v1
        with:
          launch: acme # buscano.com/l/acme
```

To fail the job in place of an issue, add `mode: check`.

## Results

| Listing | Meaning |
| --- | --- |
| Live | The page has a link to your domain. The link is `followed`, `nofollow`, `ugc` or `sponsored`. |
| Named, no plain link | The page has your domain in a redirect or in script data. |
| No link | The page opens without your domain. |
| Gone | The page answers 404 or 410. |
| Not checked | The site blocks automated requests, did not answer, or draws the page with a script. |

Only "No link" and "Gone" count as lost. The action keeps one issue with them, updates it on each run, and closes it when each listing is live.

The job summary also names five free directories that are not in your list, from the [Buscano catalog](https://buscano.com/directories).

## Inputs and outputs

| Input | |
| --- | --- |
| `launch` | The name in your Buscano launch address |
| `listings` | The addresses of your listing pages, one on each line |
| `domain` | Your product's domain. Necessary only without `launch` |
| `mode` | `issue` (default) or `check` |
| `token` | Writes the issue. Default: the token of the job |

Outputs: `live` and `lost` are numbers, and `results` is JSON with the address, the state and the link of each listing.

The action has no dependencies and needs no checkout and no Buscano account. It opens your listing pages, and asks buscano.com for the launch and the catalog.

## License

[MIT](LICENSE)
