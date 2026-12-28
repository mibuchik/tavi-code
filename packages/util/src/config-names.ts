// Ordered from lowest to highest priority, matching Core's config merge.
// Writers should update the last existing file instead of shadowing it.
export const configNames = ["xall.json", "xall.jsonc", "tavi.json", "tavi.jsonc"]
export const projectDirectories = [".xall", ".tavi"]
