# VINPassport app

The dashboard behind [app.passport.vin](https://app.passport.vin/), where manufacturers, dealers and
owners will keep their vehicles' passports. Today it is a clickable demo on made-up data: there is no
account to create, no backend, and nothing you type leaves your browser.

The public site is [passport.vin](https://passport.vin/). The contract and its tooling live in
[VINPassport/VINPassport](https://github.com/VINPassport/VINPassport).

## What the demo shows

Open [app.passport.vin](https://app.passport.vin/) and pick a view from the **DEMO** bar at the top of
any screen.

| View | Who it plays | What you can try |
|---|---|---|
| **Trade** | a dealer, Brightmere Motors | take a vehicle into stock in seven steps, add records, answer a buyer's request with a certificate, confirm an owner's meter reading, manage the team and its log |
| **Owner** | Jordan Vale, on a phone | add their own vehicle (it starts with two typing mistakes, so the checks show), share a certificate, hand the vehicle over to a buyer, see the battery's passport linked from the car |
| **Manufacturer** | Strendt Automotive AG | register vehicles in batches, see the maker codes and limits set during verification, and see how battery passports will work: issuing one, the three access levels of the EU Battery Regulation's Annex XIII, and the public page its QR code opens |
| **Staff** | the VINPassport team | the verification queue, the directory of verified businesses (with revoking), corrections and disputes |
| **Reader** | anyone with a link, no account | open a certificate and see what it proves, never the value behind it |

Proofs are simulated. At **Real** speed they take about as long as they did when we measured them on
a laptop, a phone and a proof server in December 2026; **Fast** and **Instant** are there to save
time. **Reset demo** in the same bar puts everything back as it started.

## How it is built

- Plain HTML, CSS and JavaScript modules in [`site/`](site/). No framework and no build step.
- The page loads nothing from anywhere else: its Content Security Policy allows only its own files.
- The demo keeps its state in your browser's local storage and sends nothing.
- Every business, person, plate and identifier is made up, and email addresses use `example.com`.

To run it locally, serve `site/` as the web root, for example with `npx serve site`, and open the
address it prints. It needs to be served from the root because it loads its files from `/assets/`.

`site/` is published to GitHub Pages as it is by [`.github/workflows/pages.yml`](.github/workflows/pages.yml)
on every push to `main` that touches it.

## Licence

Code: Apache License 2.0 ([`LICENSE`](LICENSE)). Fonts: Montserrat and IBM Plex Sans under the SIL Open
Font License ([`site/assets/fonts/`](site/assets/fonts/)).
