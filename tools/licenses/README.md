# License text fallbacks for the Windows package

`tools/package.py` reads license files shipped in each Cargo crate, matching
filenames case-insensitively (including `windows-rs`'s `license-mit` and
`license-apache-2.0`). When a crates.io package has no such files, it uses the
exact `name@version` entry in `sources.json`. A missing license stops packaging
before the ZIP or its checksum is written.

- `alloc-stdlib` and the three `webview2-rs` crates: repository license at the
  commit recorded by each released crate in `.cargo_vcs_info.json`. The two
  `webview2-rs` commits have identical license bytes and share one copy here.
- `selectors`: its sources carry the MPL-2.0 header; upstream Stylo commit
  `34d25f741765a0bdb894f8271852e633299352d8` has no license file for this crate.
  This directory carries Mozilla's MPL-2.0 text; notices also link to the exact
  downloadable crate sources.

When bumping a dependency, look for the license in the new crate first. If a
fallback is still needed, check the new release's metadata and upstream sources
before adding an entry. Notice generation does not fetch licenses at build time.
