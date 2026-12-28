import { expect, test } from "bun:test"
import { takeDraft } from "../src/component/prompt/draft-stash"
import { createAppFixture } from "./fixture/app"

test("the about alias opens Help with product version, company and assistant", async () => {
  takeDraft(undefined)
  await using app = await createAppFixture({ width: 100, height: 30, config: { animations: false } })
  await app.ready
  const home = await app.waitForFrame((frame) => frame.includes("/models"))
  expect(home).toContain("████████                 ██")
  await app.mockInput.typeText("/about")
  await app.waitForFrame((frame) => frame.includes("Help"))
  app.mockInput.pressKey("RETURN")
  const help = await app.waitForFrame((frame) => frame.includes("Aperfold"))
  expect(help).toContain("Tavi Code test")
  expect(help).toContain("Tavi")
})
