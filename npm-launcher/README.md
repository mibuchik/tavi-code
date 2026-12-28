# Tavi Code launcher

This launcher runs [Tavi Code](https://github.com/mibuchik/tavi-code) by [Aperfold](https://aperfold.vercel.app) on Linux x64 and Windows x64.

From the repository root, inspect the launcher version or start the matching release.

```bash
node npm-launcher/bin/tavi.mjs --launcher-version
node npm-launcher/bin/tavi.mjs --help
```

On first use the launcher downloads the matching release archive and verifies its SHA-256 checksum before extraction. The executable is cached by version. The npm package name and earlier command aliases remain available for upgrades. Historical binaries retain the interface of their release.

For current source builds, follow the [repository instructions](https://github.com/mibuchik/tavi-code#build-the-current-version).

Licensed under [AGPL-3.0-or-later](LICENSE). The original opencode MIT notice is preserved in [NOTICE.md](NOTICE.md).
